import fs from 'node:fs'

const HEADER = `-- ============================================================
-- BETA 2.1 - Particulas (acumulos) e estouro
-- ============================================================
-- Aplicar depois de 16. Pode rodar mais de uma vez.
--
-- Arma (com elemento, marcada) e habilidade (marcada) somam Particulas do
-- elemento no alvo: sem teto, durando 3 turnos do alvo e renovando a cada
-- aplicacao. No leque de acoes o jogador escolhe "Executar Particulas de X":
-- consome a pilha e soma dano por particula conforme o tier usado (Comum
-- 1,5% PV + 10; Especial 2% + 15; Suprema 3% + 20). Ataque basico = 0 PE.
--
-- Testar antes de usar em mesa (tests/combat-sql.mjs com DATABASE_URL).

begin;

-- ---------- 1. catalogo do servidor: as 9 particulas ----------
insert into public.combat_conditions (id, name, kind, pct_hp, flat, turns, max_stacks, tick, attribute, amount, flags) values
  ('particula_elix','Particulas de Elix','particula',null,null,3,99,'nenhum',null,null,'{}'::jsonb),
  ('particula_gaia','Particulas de Gaia','particula',null,null,3,99,'nenhum',null,null,'{}'::jsonb),
  ('particula_galeo','Particulas de Galeo','particula',null,null,3,99,'nenhum',null,null,'{}'::jsonb),
  ('particula_glacis','Particulas de Glacis','particula',null,null,3,99,'nenhum',null,null,'{}'::jsonb),
  ('particula_granite','Particulas de Granite','particula',null,null,3,99,'nenhum',null,null,'{}'::jsonb),
  ('particula_ignis','Particulas de Ignis','particula',null,null,3,99,'nenhum',null,null,'{}'::jsonb),
  ('particula_marine','Particulas de Marine','particula',null,null,3,99,'nenhum',null,null,'{}'::jsonb),
  ('particula_umbra','Particulas de Umbra','particula',null,null,3,99,'nenhum',null,null,'{}'::jsonb),
  ('particula_aura','Particulas de Aura','particula',null,null,3,99,'nenhum',null,null,'{}'::jsonb)
on conflict (id) do update set kind = excluded.kind, turns = excluded.turns,
  max_stacks = excluded.max_stacks, tick = excluded.tick, pct_hp = excluded.pct_hp,
  flat = excluded.flat, flags = excluded.flags;

`
const PARTICLES = `
    -- Beta 2.1: Particulas. A habilidade marca 'particulas'; a ARMA equipada
    -- (com elemento, marcada) aplica junto em habilidade de ataque. Sem teto:
    -- cada aplicacao soma na pilha e renova 3 turnos. Reacoes elementais nao
    -- mexem nisto (marcas sao outro efeito).
    v_recip := coalesce(p_target_participant_id, v_ally, p_actor_participant_id);
    if coalesce((v_ability.definition ->> 'particulas')::boolean, false)
       and coalesce(v_ability.definition -> 'effects' -> 0 ->> 'element', '') <> '' then
      v_elem := v_ability.definition -> 'effects' -> 0 ->> 'element';
      v_step := case v_tier when 'suprema' then 3 when 'sintetica' then 2 when 'especial' then 2 else 1 end;
      v_out := v_out || public.combat_particles_add(v_battle.id, p_actor_participant_id, v_recip, v_elem, v_step);
    end if;
    if (v_actor ->> 'kind') = 'character'
       and exists (select 1 from jsonb_array_elements(coalesce(v_ability.definition -> 'effects', '[]'::jsonb)) x
                    where x ->> 'target' = 'enemy') then
      select i.definition ->> 'element', i.category into v_elem, v_wq
        from character_equipment ce
        join items i on i.id = ce.item_id
       where ce.character_id = (v_actor ->> 'ref')::uuid
         and ce.slot = 'arma'
         and coalesce((i.definition ->> 'particulas')::boolean, false)
         and coalesce(i.definition ->> 'element', '') <> ''
       limit 1;
      if v_elem is not null then
        v_step := case v_wq when 'exotico' then 4 when 'mitico' then 3 when 'raro' then 2 else 1 end;
        v_out := v_out || public.combat_particles_add(v_battle.id, p_actor_participant_id, v_recip, v_elem, v_step);
      end if;
    end if;

    -- Beta 2.1: estouro — o leque escolheu "Executar Particulas de X".
    if coalesce(p_estourar, '') <> '' then
      v_out := v_out || public.combat_particles_burst(v_battle.id, p_actor_participant_id, v_recip,
        p_estourar, v_tier, coalesce((public.combat_participant_base(v_recip) ->> 'hp_max')::int, 0));
    end if;
`

const HELPERS = `-- ---------- 1.b helpers das particulas ----------
create or replace function public.combat_particles_add(p_battle_id uuid, p_actor uuid, p_target uuid, p_element text, p_step int)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  v_id text;
begin
  if p_target is null or coalesce(p_element, '') = '' or coalesce(p_step, 0) <= 0 then
    return '[]'::jsonb;
  end if;
  v_id := 'particula_' || lower(p_element);
  if not exists (select 1 from public.combat_conditions where id = v_id) then
    return '[]'::jsonb;
  end if;
  insert into battle_effects(battle_session_id, target_participant_id, source_participant_id, ability_id,
                             kind, attribute, amount, remaining_turns, skip_next_tick, condition_id, stacks, tick, flags)
    values (p_battle_id, p_target, p_actor, null, 'condicao', '', 0, 3, false, v_id, p_step, 'nenhum', '{}'::jsonb)
    on conflict (target_participant_id, kind, attribute, (coalesce(element, '')), (coalesce(condition_id, ''))) do update
      set stacks = battle_effects.stacks + excluded.stacks, remaining_turns = 3, updated_at = now();
  return jsonb_build_array(jsonb_build_object('kind', 'particula', 'element', p_element, 'step', p_step, 'target', p_target));
end;
$fn$;

create or replace function public.combat_particles_burst(p_battle_id uuid, p_actor uuid, p_target uuid, p_element text, p_tier text, p_hp_max int)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  v_id text;
  v_stacks int;
  v_pct numeric;
  v_flat int;
  v_extra int;
begin
  if p_target is null or coalesce(p_element, '') = '' then
    return '[]'::jsonb;
  end if;
  v_id := 'particula_' || lower(p_element);
  select stacks into v_stacks from battle_effects
   where battle_session_id = p_battle_id and target_participant_id = p_target
     and kind = 'condicao' and condition_id = v_id
   for update;
  if coalesce(v_stacks, 0) <= 0 then
    return '[]'::jsonb;
  end if;
  if p_tier = 'suprema' then v_pct := 0.03; v_flat := 20;
  elsif p_tier in ('sintetica', 'especial') then v_pct := 0.02; v_flat := 15;
  else v_pct := 0.015; v_flat := 10;
  end if;
  v_extra := round(v_stacks * (v_pct * greatest(0, coalesce(p_hp_max, 0)) + v_flat));
  delete from battle_effects
   where battle_session_id = p_battle_id and target_participant_id = p_target
     and kind = 'condicao' and condition_id = v_id;
  return jsonb_build_array(
    (jsonb_build_object('kind', 'estouro', 'element', p_element, 'particles', v_stacks, 'extra', v_extra)
     || case when v_extra > 0 then public.combat_apply_damage(p_target, v_extra) else '{}'::jsonb end));
end;
$fn$;

revoke all on function public.combat_particles_add(uuid,uuid,uuid,text,int) from public, anon, authenticated;
revoke all on function public.combat_particles_burst(uuid,uuid,uuid,text,text,int) from public, anon, authenticated;

`
const BASIC = `-- ---------- 2. ataque basico (0 PE, dano de habilidade Comum) ----------
create or replace function public.combat_basic_attack(p_action_id uuid, p_actor_participant_id uuid, p_target_participant_id uuid, p_estourar text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  v_battle battle_sessions;
  v_actor jsonb;
  v_target jsonb;
  v_current uuid;
  v_cfg_die int;
  v_cfg_inc int;
  v_scaler int;
  v_n int;
  v_raw int;
  v_out jsonb := '[]'::jsonb;
  v_result jsonb;
begin
  select b.* into v_battle from battle_sessions b
    join battle_participants bp on bp.battle_session_id = b.id
   where bp.id = p_actor_participant_id and b.status = 'active'
   for update of b;
  if v_battle.id is null then raise exception 'Combate nao esta ativo.'; end if;
  if not public.combat_controls(p_actor_participant_id) then raise exception 'Voce nao controla este personagem.'; end if;
  v_current := public.combat_current_participant(v_battle.id);
  if v_current <> p_actor_participant_id then raise exception 'Nao e o turno deste personagem.'; end if;
  if p_target_participant_id is null then raise exception 'Escolha um alvo.'; end if;

  v_actor := public.combat_participant_base(p_actor_participant_id);
  v_target := public.combat_participant_base(p_target_participant_id);
  if (v_actor ->> 'side') = (v_target ->> 'side') then raise exception 'Nao e possivel atacar um aliado.'; end if;

  select cfg_die, cfg_inc into v_cfg_die, v_cfg_inc from ability_tier_config where tier = 'comum';
  v_scaler := public.combat_effective_attr(p_actor_participant_id, 'attack');
  v_n := least(200, greatest(1, v_scaler) * 10);
  v_raw := v_cfg_inc + public.combat_roll_sum(v_n, v_cfg_die);
  v_out := v_out || (public.combat_apply_damage(p_target_participant_id, v_raw) || jsonb_build_object('basico', true));

  if coalesce(p_estourar, '') <> '' then
    v_out := v_out || public.combat_particles_burst(v_battle.id, p_actor_participant_id, p_target_participant_id,
      p_estourar, 'comum', coalesce((v_target ->> 'hp_max')::int, 0));
  end if;

  v_result := jsonb_build_object('action_id', p_action_id, 'actor', p_actor_participant_id,
    'actor_name', v_actor ->> 'name', 'ability_name', 'Ataque basico', 'tier', 'comum', 'cost', 0,
    'critico', false, 'ponto_vital', false, 'execution', null, 'effects', v_out);
  insert into battle_actions(id, battle_session_id, actor_participant_id, ability_id, kind, round_number, result)
    values (p_action_id, v_battle.id, p_actor_participant_id, null, 'ability', v_battle.round_number, v_result);
  return v_result;
end;
$fn$;

grant execute on function public.combat_basic_attack(uuid,uuid,uuid,text) to authenticated;
`

// ---------- extrai combat_use_ability do patch 15 (ja traz as condicoes) ----------
const src15 = fs.readFileSync('supabase/15_beta-1.9-condicoes.sql', 'utf8')
const inicio = src15.indexOf('create or replace function public.combat_use_ability')
if (inicio < 0) throw new Error('nao achei combat_use_ability em 15_beta-1.9-condicoes.sql')
const delim = /as (\$[A-Za-z_]*\$)/.exec(src15.slice(inicio))[1]
const fim = src15.indexOf(delim + ';', inicio)
const func = src15.slice(inicio, fim + delim.length + 1)

// 6 parametros -> 7 (p_estourar) — a assinatura ocupa varias linhas
const retIdx = func.indexOf('returns')
const cab = func.slice(0, retIdx)
const abre = cab.indexOf('(')
const fecha = cab.lastIndexOf(')')
const params = cab.slice(abre + 1, fecha).split(',').map((s) => s.trim()).filter(Boolean)
if (!params.some((p) => p.startsWith('p_estourar'))) params.push('p_estourar text default null')
let corpo = cab.slice(0, abre + 1) + params.join(',\n  ') + cab.slice(fecha) + func.slice(retIdx)

// variaveis usadas pelo bloco das particulas
corpo = corpo.replace(/declare\r?\n/, 'declare\n  v_recip uuid;\n  v_elem text;\n  v_step int;\n  v_wq text;\n')

// bloco das particulas + estouro, logo antes do retorno
const alvo = corpo.lastIndexOf('return v_result;')
if (alvo < 0) throw new Error('nao achei o return v_result no combate_use_ability')
corpo = corpo.slice(0, alvo) + PARTICLES + '\n' + corpo.slice(alvo)

const DROP = 'drop function if exists public.combat_use_ability(uuid, uuid, uuid, uuid, uuid, boolean);\n\n'
const out = HEADER + DROP + corpo + '\n\n' + HELPERS + BASIC + '\ncommit;\n'
fs.writeFileSync('supabase/17_beta-2.1-particulas.sql', out, 'utf8')
console.log('patch 17: ' + out.split('\n').length + ' linhas')
console.log('parametros: ' + params.length)
console.log('checks -> particulas_add: ' + out.includes('combat_particles_add') +
  ' | estouro: ' + out.includes('p_estourar') + ' | basico: ' + out.includes('combat_basic_attack') +
  ' | drop antigo: ' + out.includes('drop function if exists public.combat_use_ability'))


