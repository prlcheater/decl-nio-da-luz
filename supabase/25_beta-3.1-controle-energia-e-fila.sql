-- ============================================================
-- BETA 3.1 - Controle de grupo, energia, regeneração e fila estável
-- ============================================================
-- Aplicar depois do 24. Pode rodar mais de uma vez.
--
-- Regras (simples de propósito):
-- 1. Controle de grupo, pelas flags do catálogo combat_conditions:
--    - Incapacitado (blocksAction + blocksMove): petrificação, congelado, espasmo.
--      Não age nem se move até acabar ou alguém purificar.
--    - Preso (blocksMove): enraizado, imobilização. Age, mas não se move.
--    - Silenciado (blocksAbility): silêncio, medo. Só ataque básico.
--    - Purificação remove debuffs e condições negativas (partículas e marcas ficam).
--    O efeito "Controle" das habilidades (medo, imobilização, silêncio) e o
--    efeito "Purificação" agora funcionam no combate.
-- 2. Durações: o catálogo dura o dobro (conta a cada passe do mestre). O dano
--    contínuo por turno cai pela metade: o total por aplicação fica o mesmo de
--    antes, só espalhado. Durações já salvas nas habilidades dobram 1 vez.
--    Invocação: a duração escolhida (turnos do invocador) vira passes x
--    participantes da fila, então ela ataca nos N turnos do invocador.
-- 3. Recarga segue por rodada: especial 1, suprema 2 rodadas (antes 3).
-- 4. Regeneração lenta: a cada rodada nova, elementalista vivo recupera 10% da
--    energia e 3% da vida. Inimigo não gasta energia (só recarga).
-- 5. Efeito novo "Energia": restaura PE de outro aliado (metade da potência da cura).
-- 6. Fila: quem está a 0 PV é pulado ao passar o turno; entrar ou sair alguém no
--    meio do combate não muda de quem é a vez.

begin;

create table if not exists public.app_migrations (id text primary key, applied_at timestamptz not null default now());
alter table public.app_migrations enable row level security;

-- ---------- 1. catálogo: controles novos, flags, durações x2 e dano por turno / 2 ----------
insert into public.combat_conditions (id, name, kind, pct_hp, flat, turns, max_stacks, tick, attribute, amount, flags) values
  ('enraizado','Enraizado','estado',null,null,4,1,'nenhum',null,null,'{"blocksMove":true}'::jsonb),
  ('imobilizacao','Imobilização','estado',null,null,4,1,'nenhum',null,null,'{"blocksMove":true}'::jsonb),
  ('silencio','Silêncio','estado',null,null,4,1,'nenhum',null,null,'{"blocksAbility":true}'::jsonb),
  ('medo','Medo','estado',null,null,4,1,'nenhum',null,null,'{"blocksAbility":true}'::jsonb)
on conflict (id) do update set name = excluded.name, kind = excluded.kind, flags = excluded.flags;

update public.combat_conditions c set turns = v.turns, pct_hp = coalesce(v.pct, c.pct_hp)
  from (values
    ('lentidao',6,null::numeric),('veneno',8,0.02),('sangramento',6,0.01),('corrosao',6,null),('fragilidade',4,null),
    ('enfraquecimento',6,null),('regeneracao',6,0.025),('foco',4,null),('queimadura',6,0.025),('crepitacao',6,0.01),
    ('brasa',4,0.01),('molhado',4,null),('afogamento',4,0.015),('congelado',2,null),('hipotermia',6,0.015),
    ('geada',6,null),('germinacao',8,0.01),('esporos',6,0.005),('eletrocucao',4,0.015),('espasmo',2,null),
    ('sobrecarga',4,null),('desorientacao',4,null),('vendaval',2,null),('esmagamento',6,0.01),('gravidade',4,null),
    ('petrificacao',2,null),('drenagem',4,0.015),('maldicao',6,0.01),('corrosao_sombria',6,null),('julgamento',4,0.02),
    ('purificacao',2,null),
    ('particula_elix',6,null),('particula_gaia',6,null),('particula_galeo',6,null),('particula_glacis',6,null),
    ('particula_granite',6,null),('particula_ignis',6,null),('particula_marine',6,null),('particula_umbra',6,null),
    ('particula_aura',6,null)
  ) as v(id, turns, pct)
 where c.id = v.id;

update public.combat_conditions set flags = flags || '{"blocksAction":true,"blocksMove":true}'::jsonb
 where id in ('petrificacao','congelado','espasmo');

-- ---------- helpers ----------
-- O participante tem alguma condição ativa com esta flag?
create or replace function public.combat_has_flag(p_participant uuid, p_flag text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from battle_effects b join combat_conditions cc on cc.id = b.condition_id
                  where b.target_participant_id = p_participant and b.kind = 'condicao'
                    and coalesce((cc.flags ->> p_flag)::boolean, false));
$$;
revoke all on function public.combat_has_flag(uuid, text) from public, anon, authenticated;

-- Remove debuffs e condições negativas (fica: partículas, marcas, buffs, benéficas).
create or replace function public.combat_cleanse(p_target uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  with gone as (
    delete from battle_effects b
     where b.target_participant_id = p_target
       and (b.kind = 'debuff'
            or (b.kind = 'condicao' and b.condition_id not like 'particula\_%'
                and not coalesce((select (cc.flags ->> 'beneficial')::boolean from combat_conditions cc where cc.id = b.condition_id), false)))
    returning 1)
  select count(*) into v_n from gone;
  return v_n;
end;
$$;
revoke all on function public.combat_cleanse(uuid) from public, anon, authenticated;

-- A condição "Purificação" (escolhida nas condições da habilidade) limpa ao entrar.
create or replace function public.combat_purify_on_apply() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.condition_id = 'purificacao' and (tg_op = 'INSERT' or new.remaining_turns > old.remaining_turns) then
    perform public.combat_cleanse(new.target_participant_id);
  end if;
  return null;
end;
$$;
drop trigger if exists battle_effects_purify on public.battle_effects;
create trigger battle_effects_purify after insert or update on public.battle_effects
  for each row execute function public.combat_purify_on_apply();

-- ---------- 2. ação barrada por controle (no mesmo gatilho do limite de 2 ações) ----------
create or replace function public.combat_action_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'ability' then
    if public.combat_has_flag(new.actor_participant_id, 'blocksAction') then
      raise exception 'Incapacitado: este personagem não pode agir até o efeito acabar ou ser purificado.';
    end if;
    if not coalesce((new.result ->> 'basico')::boolean, false)
       and public.combat_has_flag(new.actor_participant_id, 'blocksAbility') then
      raise exception 'Silenciado: só o ataque básico está liberado.';
    end if;
    if (select count(*) from battle_actions
         where battle_session_id = new.battle_session_id and actor_participant_id = new.actor_participant_id
           and round_number = new.round_number and kind = 'ability') >= 2 then
      raise exception 'Limite de 2 ações por turno. Aguarde o mestre passar o turno.';
    end if;
  end if;
  return new;
end;
$$;

-- ---------- 3. invocação: duração em turnos do invocador = passes x fila ----------
create or replace function public.combat_summon_scale() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.summoner_participant_id is not null and new.summon_turns is not null then
    new.summon_turns := new.summon_turns * greatest(1, (select count(*) from battle_participants
      where battle_session_id = new.battle_session_id and summoner_participant_id is null));
  end if;
  return new;
end;
$$;
drop trigger if exists battle_participants_summon_scale on public.battle_participants;
create trigger battle_participants_summon_scale before insert on public.battle_participants
  for each row execute function public.combat_summon_scale();

-- ---------- 4. fila estável: entrar/sair alguém não muda de quem é a vez ----------
create or replace function public.combat_keep_turn() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r battle_participants;
  v_sess battle_sessions;
  v_n int;
  v_before int;
  v_cur int;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if r.summoner_participant_id is not null then return null; end if;
  select * into v_sess from battle_sessions where id = r.battle_session_id;
  -- Só depois que o combate começou (montagem da mesa não mexe na vez).
  if v_sess.id is null or v_sess.status <> 'active'
     or not exists (select 1 from battle_actions where battle_session_id = v_sess.id) then return null; end if;
  select count(*) into v_n from battle_participants where battle_session_id = r.battle_session_id and summoner_participant_id is null;
  select count(*) into v_before from battle_participants p
   where p.battle_session_id = r.battle_session_id and p.summoner_participant_id is null and p.id <> r.id
     and (p.initiative_total > r.initiative_total
          or (p.initiative_total = r.initiative_total and (p.name collate "C" < r.name collate "C"
              or (p.name = r.name and p.id < r.id))));
  if tg_op = 'INSERT' then
    if v_n <= 1 then return null; end if;
    v_cur := v_sess.current_turn_index % (v_n - 1);
    if v_before <= v_cur then
      update battle_sessions set current_turn_index = v_cur + 1 where id = v_sess.id;
    end if;
  else
    v_cur := v_sess.current_turn_index % (v_n + 1);
    if v_before < v_cur then v_cur := v_cur - 1; end if;
    update battle_sessions set current_turn_index = case when v_n > 0 then v_cur % v_n else 0 end where id = v_sess.id;
  end if;
  return null;
end;
$$;
drop trigger if exists battle_participants_keep_turn on public.battle_participants;
create trigger battle_participants_keep_turn after insert or delete on public.battle_participants
  for each row execute function public.combat_keep_turn();

-- ---------- 5. partículas duram 6 passes (cópia do 17) ----------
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
    values (p_battle_id, p_target, p_actor, null, 'condicao', '', 0, 6, false, v_id, p_step, 'nenhum', '{}'::jsonb)
    on conflict (target_participant_id, kind, attribute, (coalesce(element, '')), (coalesce(condition_id, ''))) do update
      set stacks = battle_effects.stacks + excluded.stacks, remaining_turns = 6, updated_at = now();
  return jsonb_build_array(jsonb_build_object('kind', 'particula', 'element', p_element, 'step', p_step, 'target', p_target));
end;
$fn$;

-- ---------- validador: efeito "energia" e duração até 40 (cópia do 23) ----------
create or replace function public.valid_ability_definition(d jsonb)
returns boolean language plpgsql immutable set search_path = public as $$
declare
  e jsonb;
  k text;
  attrs text[] := array['attack','resistance','agility','intellect','charisma'];
  timed boolean;
begin
  if d is null then return true; end if;
  if jsonb_typeof(d) <> 'object' or d->>'version' is distinct from '1'
     or jsonb_typeof(d->'effects') is distinct from 'array' then return false; end if;
  if jsonb_array_length(d->'effects') not between 1 and 8 then return false; end if;
  if d ? 'summonName' and d->'summonName' <> 'null'::jsonb
     and (jsonb_typeof(d->'summonName') <> 'string' or length(d->>'summonName') > 40) then return false; end if;
  for e in select value from jsonb_array_elements(d->'effects') loop
    if jsonb_typeof(e) <> 'object' or not (e ?& array['kind','scaler','element','appliesElement','target','attribute','amount','duration','state']) then return false; end if;
    k := e->>'kind';
    if k is null or not (k = any(array['dano','cura','escudo','buff','debuff','controle','purificacao','preparacao','movimento','invocacao','energia']))
      or e->>'scaler' is null or not (e->>'scaler' = any(attrs)) then return false; end if;
    if e->'element' <> 'null'::jsonb and not (e->>'element' = any(array['Élix','Gaia','Galeo','Glácis','Granite','Ignis','Marine','Umbra','Aura'])) then return false; end if;
    if jsonb_typeof(e->'appliesElement') <> 'boolean' then return false; end if;
    if (e->>'appliesElement')::boolean and e->'element' = 'null'::jsonb then return false; end if;
    if k in ('dano','debuff','controle') then
      if e->>'target' is distinct from 'enemy' then return false; end if;
    elsif k = 'energia' then
      if e->>'target' is distinct from 'ally' then return false; end if;
    elsif k in ('movimento','invocacao') then
      if e->>'target' is distinct from 'self' then return false; end if;
    elsif e->>'target' is null or e->>'target' not in ('ally','self') then return false;
    end if;
    if d->'effects'->0->>'kind' = 'movimento' and e->>'target' <> 'self' then return false; end if;
    if k in ('buff','debuff') then
      if e->>'attribute' is null or not (e->>'attribute' = any(attrs))
        or jsonb_typeof(e->'amount') <> 'number' then return false; end if;
      if (e->>'amount')::numeric <> trunc((e->>'amount')::numeric) or (e->>'amount')::numeric not between 1 and 10 then return false; end if;
    elsif e->'attribute' <> 'null'::jsonb or e->'amount' <> 'null'::jsonb then return false;
    end if;
    timed := (e->>'appliesElement')::boolean or k in ('buff','debuff','controle','preparacao','invocacao');
    if timed then
      if jsonb_typeof(e->'duration') <> 'number' then return false; end if;
      if (e->>'duration')::numeric <> trunc((e->>'duration')::numeric) or (e->>'duration')::numeric not between 1 and 40 then return false; end if;
    elsif e->'duration' <> 'null'::jsonb then return false;
    end if;
    if k = 'controle' then
      if e->>'state' is null or e->>'state' not in ('medo','imobilizacao','silencio') then return false; end if;
    elsif k = 'preparacao' then
      if e->>'state' is distinct from 'marca' then return false; end if;
    elsif k = 'purificacao' then
      if e->>'state' is distinct from 'remover_penalidade' then return false; end if;
    elsif e->'state' <> 'null'::jsonb then return false;
    end if;
  end loop;
  return true;
exception when others then return false;
end;
$$;

create or replace function public.combat_ability_supported(d jsonb)
returns boolean language plpgsql immutable set search_path = public as $$
declare e jsonb;
begin
  if d is null then return true; end if;
  if not public.valid_ability_definition(d) then return false; end if;
  for e in select value from jsonb_array_elements(d->'effects') loop
    if e->>'kind' not in ('dano','cura','escudo','buff','debuff','invocacao','controle','purificacao','energia') then return false; end if;
  end loop;
  return true;
exception when others then return false;
end;
$$;

-- ---------- mover token: preso não se move (cópia do 23) ----------
create or replace function public.vtt_move_token(p_token_id uuid, p_x double precision, p_y double precision)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_participant uuid;
  v_owner uuid;
  v_battle uuid;
begin
  select t.participant_id, t.battle_session_id, coalesce(p.summoner_participant_id, p.id)
    into v_participant, v_battle, v_owner
    from battle_tokens t join battle_participants p on p.id = t.participant_id where t.id = p_token_id;
  if v_participant is null then raise exception 'Token inexistente.'; end if;

  if not coalesce(is_mestre(), false) then
    if not public.combat_controls(v_participant) then raise exception 'Sem permissão para mover este token.'; end if;
    if not exists (select 1 from battle_sessions s where s.id = v_battle and s.status = 'active') then
      raise exception 'O combate não está ativo.';
    end if;
    -- 3.1: enraizado, imobilizado, petrificado ou congelado não se move.
    if public.combat_has_flag(v_participant, 'blocksMove') then
      raise exception 'Preso: este personagem não pode se mover agora.';
    end if;
    if public.combat_current_participant(v_battle) is distinct from v_owner then
      raise exception 'Só dá para mover o personagem na sua vez.';
    end if;
  end if;

  update battle_tokens
     set x = least(1, greatest(0, p_x)), y = least(1, greatest(0, p_y))
   where id = p_token_id;
end;
$$;
revoke all on function public.vtt_move_token(uuid, double precision, double precision) from public, anon;
grant execute on function public.vtt_move_token(uuid, double precision, double precision) to authenticated;

-- ---------- habilidade: energia, controle, purificação, inimigo sem PE, recarga (cópia do 23) ----------
create or replace function public.combat_use_ability(p_action_id uuid,
  p_actor_participant_id uuid,
  p_ability_id uuid,
  p_target_participant_id uuid,
  p_ally_target_participant_id uuid default null,
  p_ponto_vital boolean default false,
  p_estourar text default null,
  p_extra_targets uuid[] default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_recip uuid;
  v_elem text;
  v_step int;
  v_wq text;
  v_existing battle_actions;
  v_battle battle_sessions;
  v_actor jsonb;
  v_target_side text;
  v_ally uuid;
  v_ability abilities;
  v_level int;
  v_effects jsonb;
  v_has_hostile boolean;
  v_last_round int;
  v_cd int;
  v_cost int;
  v_tier text;
  v_cfg_die int; v_cfg_inc int; v_pct numeric; v_dc int;
  v_exec jsonb := null;
  v_roll int; v_int int;
  v_crit boolean;
  v_dano_mult numeric := 1;
  e jsonb;
  v_recipient uuid;
  v_rec jsonb;
  v_scaler int; v_n int; v_raw int; v_gain int;
  v_item jsonb;
  v_mark battle_effects;
  v_reaction text;
  v_reacted uuid[] := '{}';
  v_secondary jsonb;
  v_sec record;
  v_condrow record;
  v_out jsonb := '[]'::jsonb;
  v_result jsonb;
  v_targets uuid[];
  v_ti int;
  v_area text;
  v_first_target uuid;
begin
  if p_action_id is null then raise exception 'Ação sem identificador.'; end if;
  if p_ability_id is null then raise exception 'Escolha uma habilidade (o ataque básico usa combat_basic_attack).'; end if;

  select s.* into v_battle from battle_sessions s join battle_participants p on p.battle_session_id = s.id
   where p.id = p_actor_participant_id and s.status = 'active' for update of s;
  if v_battle.id is null then raise exception 'Combate não está ativo.'; end if;

  select * into v_existing from battle_actions where id = p_action_id;
  if found then
    if v_existing.actor_participant_id is distinct from p_actor_participant_id then raise exception 'Identificador de ação já usado.'; end if;
    return v_existing.result;
  end if;

  if not public.combat_controls(p_actor_participant_id) then raise exception 'Você não controla este participante.'; end if;
  if public.combat_current_participant(v_battle.id) is distinct from p_actor_participant_id then raise exception 'Não é o turno deste participante.'; end if;

  v_actor := public.combat_participant_base(p_actor_participant_id);
  -- Regra de 0 PV ainda pendente com Paulo: não bloqueia aqui (mesmo comportamento anterior).

  if v_actor->>'kind' = 'character' then
    select ca.level into v_level from character_abilities ca where ca.character_id = (v_actor->>'ref')::uuid and ca.ability_id = p_ability_id;
  else
    select ea.level into v_level from enemy_abilities ea where ea.enemy_id = (v_actor->>'enemy_id')::uuid and ea.ability_id = p_ability_id;
    v_dano_mult := case v_actor->>'tier' when 'elite' then 0.9 when 'boss' then 1.1 else 0.7 end;
  end if;
  if v_level is null then raise exception 'Habilidade não pertence a este participante.'; end if;
  select * into v_ability from abilities where id = p_ability_id;
  if not v_ability.combat_enabled or not public.combat_ability_supported(v_ability.definition) then
    raise exception 'Habilidade em rascunho ou não habilitada para combate.';
  end if;

  if v_ability.definition is null then
    v_effects := jsonb_build_array(jsonb_build_object('kind', v_ability.tipo_efeito,
      'scaler', case v_ability.tipo_efeito when 'cura' then 'intellect' when 'escudo' then 'resistance' else 'attack' end,
      'target', case v_ability.tipo_efeito when 'dano' then 'enemy' else 'ally' end,
      'element', null, 'appliesElement', false));
  else
    v_effects := v_ability.definition->'effects';
  end if;
  v_has_hostile := exists (select 1 from jsonb_array_elements(v_effects) x where x->>'kind' in ('dano','debuff','controle'));

  select side into v_target_side from battle_participants where id = p_target_participant_id and battle_session_id = v_battle.id;
  if v_target_side is null then raise exception 'Alvo não está neste combate.'; end if;
  if v_has_hostile then
    if v_target_side = v_actor->>'side' then raise exception 'Sem fogo amigo: escolha um adversário.'; end if;
    v_ally := coalesce(p_ally_target_participant_id, p_actor_participant_id);
    if (select side from battle_participants where id = v_ally and battle_session_id = v_battle.id) is distinct from v_actor->>'side' then
      raise exception 'O alvo de apoio precisa ser aliado.';
    end if;
  else
    if v_target_side <> v_actor->>'side' then raise exception 'Habilidade de apoio só afeta aliados.'; end if;
    v_ally := p_target_participant_id;
  end if;

  -- 2.7: habilidade em área. O alvo principal vem em p_target; os demais (mesmo
  -- lado do principal) em p_extra_targets. Cada alvo recebe o valor cheio.
  v_area := v_ability.definition->>'area';
  v_targets := array[p_target_participant_id];
  if coalesce(array_length(p_extra_targets, 1), 0) > 0 then
    if v_area is null then raise exception 'Esta habilidade não é em área.'; end if;
    if exists (select 1 from unnest(p_extra_targets) t
                where not exists (select 1 from battle_participants bp
                                   where bp.id = t and bp.battle_session_id = v_battle.id and bp.side = v_target_side)) then
      raise exception 'Os alvos da área precisam estar no mesmo lado do alvo principal.';
    end if;
    v_targets := v_targets || array(select distinct t from unnest(p_extra_targets) t where t <> p_target_participant_id);
  end if;
  v_first_target := p_target_participant_id;

  v_tier := v_ability.type;
  v_cfg_die := case v_tier when 'especial' then 4 when 'suprema' then 8 else 2 end;
  v_cfg_inc := case v_tier when 'especial' then 15 when 'suprema' then 75 else 3 end;
  v_pct := case v_tier when 'especial' then 0.25 when 'suprema' then 0.5 else 0.1 end;
  -- 3.1: suprema volta a cada 2 rodadas (combates de 3–5 rodadas = 2 a 3 usos).
  v_cd := case v_tier when 'especial' then 1 when 'suprema' then 2 else 0 end;
  v_dc := case v_tier when 'especial' then 15 when 'suprema' then 20 else 10 end;
  select last_used_round into v_last_round from battle_ability_cooldowns where participant_id = p_actor_participant_id and ability_id = p_ability_id;
  if v_last_round is not null and v_battle.round_number - v_last_round < v_cd then raise exception 'Habilidade em recarga.'; end if;
  v_cost := round(v_pct * (v_actor->>'ep_max')::numeric);
  -- 3.1: inimigo (e invocação) não gasta energia; a recarga é o limite.
  if v_actor->>'kind' <> 'character' then v_cost := 0; end if;
  if (v_actor->>'ep')::int < v_cost then raise exception 'Energia insuficiente.'; end if;

  if v_battle.execution_test then
    v_int := public.combat_effective_attr(p_actor_participant_id, 'intellect');
    v_roll := public.combat_roll_max(public.combat_pool_size(v_int), 20);
    v_exec := jsonb_build_object('roll', v_roll, 'intellect', v_int, 'total', v_roll + v_int, 'dc', v_dc, 'success', v_roll + v_int >= v_dc);
    if not (v_exec->>'success')::boolean then v_cost := round(v_cost / 2.0); end if;
  end if;

  if v_exec is null or (v_exec->>'success')::boolean then
    v_crit := floor(random() * 20) = 19;
    for v_ti in 1 .. array_length(v_targets, 1) loop
    p_target_participant_id := v_targets[v_ti];
    if not v_has_hostile then v_ally := p_target_participant_id; end if;
    for e in select value from jsonb_array_elements(v_effects) loop
      -- Na área, efeitos em si mesmo (ou de apoio numa habilidade ofensiva) só uma vez.
      continue when v_ti > 1 and (e->>'target' = 'self' or (v_has_hostile and e->>'target' <> 'enemy'));
      v_recipient := case e->>'target' when 'enemy' then p_target_participant_id when 'self' then p_actor_participant_id else v_ally end;
      v_rec := public.combat_participant_base(v_recipient);
      v_reaction := null;
      v_mark := null;
      v_secondary := '[]'::jsonb;

      -- Fase 5: procura uma marca de outro elemento, posta pela mesma equipe, que reaja com este efeito.
      if coalesce((e->>'appliesElement')::boolean, false) and not (v_recipient = any(v_reacted)) then
        select m.* into v_mark
          from battle_effects m join battle_participants sp on sp.id = m.source_participant_id
         where m.target_participant_id = v_recipient and m.kind = 'marca'
           and m.element <> e->>'element' and sp.side = v_actor->>'side'
           and public.combat_reaction(m.element, e->>'element') is not null
           and public.combat_reaction_fits(public.combat_reaction(m.element, e->>'element'), e->>'kind')
         order by m.updated_at, m.id
         limit 1
         for update of m;
        if v_mark.id is not null then
          v_reaction := public.combat_reaction(v_mark.element, e->>'element');
          v_reacted := v_reacted || v_recipient;
          delete from battle_effects where id = v_mark.id;
        end if;
      end if;

      if e->>'kind' in ('dano','cura','escudo','energia') then
        v_scaler := public.combat_effective_attr(p_actor_participant_id, e->>'scaler');
        v_n := least(200, v_scaler * 10);
        -- 2.5: potência x3 (dano, cura e escudo) — combates de 2–5 rodadas em vez de 20+ golpes.
        v_raw := round((v_cfg_inc * v_level + public.combat_roll_sum(v_n, v_cfg_die)) * 3 * (case when v_crit then 2 else 1 end));
      end if;

      if e->>'kind' = 'dano' then
        v_raw := round(v_raw * (case when p_ponto_vital then 2 else 1 end) * v_dano_mult);
        if v_reaction in ('vaporizacao','derretimento') then v_raw := round(v_raw * 1.5); end if;
        v_item := public.combat_apply_damage(v_recipient, v_raw) || jsonb_build_object('scaler', e->>'scaler');

      elsif e->>'kind' = 'cura' then
        if v_reaction = 'germinacao' then v_raw := round(v_raw * 1.5); end if;
        v_gain := greatest(0, least((v_rec->>'hp_max')::int, (v_rec->>'hp')::int + v_raw) - (v_rec->>'hp')::int);
        if v_rec->>'kind' = 'character' then
          update characters set hp_current = least(500 + resistance*150 + level*10, hp_current + v_raw) where id = (v_rec->>'ref')::uuid;
        elsif v_rec->>'kind' = 'summon' then
          update battle_participants set summon_hp = least(summon_hp_max, summon_hp + v_raw) where id = v_recipient;
        else
          update enemy_instances set hp_current = least((v_rec->>'hp_max')::int, hp_current + v_raw) where id = (v_rec->>'ref')::uuid;
        end if;
        v_item := jsonb_build_object('kind','cura','target',v_recipient,'target_name',v_rec->>'name','scaler',e->>'scaler',
          'raw',v_raw,'healed',v_gain,'hp_after',(v_rec->>'hp')::int + v_gain,'hp_max',(v_rec->>'hp_max')::int);

      elsif e->>'kind' = 'escudo' then
        insert into battle_effects(battle_session_id, target_participant_id, source_participant_id, ability_id, kind, attribute, amount)
          values (v_battle.id, v_recipient, p_actor_participant_id, p_ability_id, 'barreira', '', greatest(1, v_raw))
          on conflict (target_participant_id, kind, attribute, (coalesce(element, '')), (coalesce(condition_id, ''))) do update
            set amount = greatest(battle_effects.amount, excluded.amount),
                source_participant_id = case when excluded.amount > battle_effects.amount then excluded.source_participant_id else battle_effects.source_participant_id end,
                ability_id = case when excluded.amount > battle_effects.amount then excluded.ability_id else battle_effects.ability_id end,
                updated_at = now();
        v_item := jsonb_build_object('kind','escudo','target',v_recipient,'target_name',v_rec->>'name','scaler',e->>'scaler','raw',v_raw,
          'barrier',(select amount from battle_effects where target_participant_id = v_recipient and kind = 'barreira'));

      elsif e->>'kind' = 'energia' then
        -- 3.1: restaura PE de outro aliado (metade da potência da cura; em si mesmo não rende).
        v_raw := round(v_raw * 0.5);
        v_gain := 0;
        if v_rec->>'kind' = 'character' and v_recipient <> p_actor_participant_id then
          v_gain := greatest(0, least((v_rec->>'ep_max')::int, (v_rec->>'ep')::int + v_raw) - (v_rec->>'ep')::int);
          update characters set ep_current = ep_current + v_gain where id = (v_rec->>'ref')::uuid;
        end if;
        v_item := jsonb_build_object('kind','energia','target',v_recipient,'target_name',v_rec->>'name','raw',v_raw,'restored',v_gain);

      elsif e->>'kind' = 'controle' then
        -- 3.1: medo/silêncio (só ataque básico) ou imobilização (não se move), pelo catálogo.
        insert into battle_effects(battle_session_id, target_participant_id, source_participant_id, ability_id,
                                   kind, attribute, amount, remaining_turns, condition_id, stacks, tick, flags)
          select v_battle.id, v_recipient, p_actor_participant_id, p_ability_id, 'condicao', '', 0, (e->>'duration')::int,
                 cc.id, 1, 'nenhum', cc.flags
            from combat_conditions cc where cc.id = e->>'state'
          on conflict (target_participant_id, kind, attribute, (coalesce(element, '')), (coalesce(condition_id, ''))) do update
            set remaining_turns = greatest(battle_effects.remaining_turns, excluded.remaining_turns),
                source_participant_id = excluded.source_participant_id, ability_id = excluded.ability_id, updated_at = now();
        v_item := jsonb_build_object('kind','controle','state',e->>'state','target',v_recipient,'target_name',v_rec->>'name',
          'duration',(e->>'duration')::int);

      elsif e->>'kind' = 'purificacao' then
        v_item := jsonb_build_object('kind','purificacao','target',v_recipient,'target_name',v_rec->>'name',
          'removed', public.combat_cleanse(v_recipient));

      elsif e->>'kind' = 'invocacao' then
        -- 2.8: cria as invocações ao lado do usuário (substitui as anteriores desta habilidade).
        v_item := public.combat_summon(v_battle.id, p_actor_participant_id, p_ability_id, v_tier,
          v_ability.definition->>'summonName', v_level, (e->>'duration')::int);

      else -- buff / debuff
        insert into battle_effects(battle_session_id, target_participant_id, source_participant_id, ability_id, kind, attribute, amount, remaining_turns, skip_next_tick)
          values (v_battle.id, v_recipient, p_actor_participant_id, p_ability_id, e->>'kind', e->>'attribute', (e->>'amount')::int, (e->>'duration')::int,
                  v_recipient = p_actor_participant_id)
          on conflict (target_participant_id, kind, attribute, (coalesce(element, '')), (coalesce(condition_id, ''))) do update
            set amount = greatest(battle_effects.amount, excluded.amount),
                remaining_turns = greatest(battle_effects.remaining_turns, excluded.remaining_turns),
                skip_next_tick = battle_effects.skip_next_tick or excluded.skip_next_tick,
                source_participant_id = excluded.source_participant_id, ability_id = excluded.ability_id,
                label = null, updated_at = now();
        v_item := jsonb_build_object('kind',e->>'kind','target',v_recipient,'target_name',v_rec->>'name',
          'attribute',e->>'attribute','amount',(e->>'amount')::int,'duration',(e->>'duration')::int);
      end if;

      -- Consequências da reação.
      if v_reaction = 'congelamento' then
        insert into battle_effects(battle_session_id, target_participant_id, source_participant_id, ability_id, kind, attribute, amount, remaining_turns, label)
          values (v_battle.id, v_recipient, p_actor_participant_id, p_ability_id, 'debuff', 'agility', 3, 2, 'Congelado')
          on conflict (target_participant_id, kind, attribute, (coalesce(element, '')), (coalesce(condition_id, ''))) do update
            set amount = greatest(battle_effects.amount, excluded.amount),
                remaining_turns = greatest(battle_effects.remaining_turns, excluded.remaining_turns),
                label = 'Congelado', updated_at = now();
      elsif v_reaction = 'conducao' then
        for v_sec in
          select m2.id as mark_id, m2.target_participant_id as pid
            from battle_effects m2
            join battle_participants sp on sp.id = m2.source_participant_id
            join battle_participants tp on tp.id = m2.target_participant_id
           where m2.battle_session_id = v_battle.id and m2.kind = 'marca' and m2.element = 'Marine'
             and sp.side = v_actor->>'side' and tp.side = v_rec->>'side' and m2.target_participant_id <> v_recipient
             and (public.combat_participant_base(m2.target_participant_id)->>'hp')::int > 0
           order by tp.initiative_total desc, tp.name collate "C", tp.id
           limit 2
        loop
          delete from battle_effects where id = v_sec.mark_id;
          v_secondary := v_secondary || public.combat_apply_damage(v_sec.pid, round(v_raw * 0.5)::int);
        end loop;
      elsif v_reaction = 'alastramento' then
        for v_sec in
          select tp.id as pid from battle_participants tp
           where tp.battle_session_id = v_battle.id and tp.side = v_rec->>'side' and tp.id <> v_recipient
             and (public.combat_participant_base(tp.id)->>'hp')::int > 0
           order by tp.initiative_total desc, tp.name collate "C", tp.id
           limit 2
        loop
          v_secondary := v_secondary || public.combat_apply_damage(v_sec.pid, round(v_raw * 0.25)::int);
        end loop;
      end if;

      if v_reaction is not null then
        v_item := v_item || jsonb_build_object('reaction', jsonb_build_object(
          'name', v_reaction, 'consumed', v_mark.element, 'element', e->>'element', 'secondary', v_secondary));
      elsif coalesce((e->>'appliesElement')::boolean, false) then
        -- Fase 4: deixa a marca do elemento no destinatário.
        insert into battle_effects(battle_session_id, target_participant_id, source_participant_id, ability_id, kind, attribute, amount, remaining_turns, skip_next_tick, element)
          values (v_battle.id, v_recipient, p_actor_participant_id, p_ability_id, 'marca', '', 1, (e->>'duration')::int,
                  v_recipient = p_actor_participant_id, e->>'element')
          on conflict (target_participant_id, kind, attribute, (coalesce(element, '')), (coalesce(condition_id, ''))) do update
            set remaining_turns = greatest(battle_effects.remaining_turns, excluded.remaining_turns),
                skip_next_tick = battle_effects.skip_next_tick or excluded.skip_next_tick,
                source_participant_id = excluded.source_participant_id, ability_id = excluded.ability_id, updated_at = now();
        v_item := v_item || jsonb_build_object('mark', e->>'element', 'mark_turns', (e->>'duration')::int);
      end if;

      v_out := v_out || v_item;
    end loop;

    -- Beta 1.9: condicoes escolhidas na habilidade (catalogo do servidor).
    -- Reaplicar renova a duracao e soma acumulos ate o maximo.
    -- 3.1: bônus do tier pela metade (o dano contínuo dura o dobro).
    v_pct := case v_tier when 'suprema' then 0.01 when 'sintetica' then 0.005 when 'especial' then 0.005 else 0 end;
    for v_condrow in
      select cc.* from public.combat_conditions cc
       where cc.id in (select jsonb_array_elements_text(coalesce(v_ability.definition -> 'condicoes', '[]'::jsonb)))
    loop
      if coalesce(v_condrow.attribute, '') <> '' then
        insert into battle_effects(battle_session_id, target_participant_id, source_participant_id, ability_id,
                                   kind, attribute, amount, remaining_turns, skip_next_tick)
          values (v_battle.id, coalesce(p_target_participant_id, v_ally, p_actor_participant_id),
                  p_actor_participant_id, p_ability_id,
                  case when coalesce(v_condrow.amount, 0) >= 0 then 'buff' else 'debuff' end,
                  v_condrow.attribute, coalesce(v_condrow.amount, 0), v_condrow.turns, false)
          on conflict (target_participant_id, kind, attribute, (coalesce(element, '')), (coalesce(condition_id, ''))) do update
            set amount = greatest(battle_effects.amount, excluded.amount),
                remaining_turns = greatest(battle_effects.remaining_turns, excluded.remaining_turns),
                updated_at = now();
      else
        insert into battle_effects(battle_session_id, target_participant_id, source_participant_id, ability_id,
                                   kind, attribute, amount, remaining_turns, skip_next_tick,
                                   condition_id, stacks, pct_hp, per_turn_flat, tick, flags)
          values (v_battle.id, coalesce(p_target_participant_id, v_ally, p_actor_participant_id),
                  p_actor_participant_id, p_ability_id, 'condicao', '', 0, v_condrow.turns, false,
                  v_condrow.id, v_condrow.max_stacks,
                  case when v_condrow.kind = 'dano_periodico'
                       then coalesce(v_condrow.pct_hp, 0) + v_pct else coalesce(v_condrow.pct_hp, 0) end,
                  coalesce(v_condrow.flat, 0), v_condrow.tick, v_condrow.flags)
          on conflict (target_participant_id, kind, attribute, (coalesce(element, '')), (coalesce(condition_id, ''))) do update
            set stacks = least(battle_effects.stacks + excluded.stacks, greatest(1, v_condrow.max_stacks)),
                remaining_turns = greatest(battle_effects.remaining_turns, excluded.remaining_turns),
                pct_hp = excluded.pct_hp, per_turn_flat = excluded.per_turn_flat,
                tick = excluded.tick, flags = excluded.flags, updated_at = now();
      end if;
      v_out := v_out || jsonb_build_object('kind', 'condicao', 'condition', v_condrow.id,
        'target', coalesce(p_target_participant_id, v_ally, p_actor_participant_id), 'turns', v_condrow.turns);
    end loop;

    -- Partículas: a habilidade marca 'particulas'; a ARMA equipada (com
    -- elemento, marcada) aplica junto em habilidade de ataque. Sem teto: cada
    -- aplicação soma na pilha e renova 3 turnos.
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

    end loop; -- alvos da área

    p_target_participant_id := v_first_target;
    if not v_has_hostile then v_ally := v_first_target; end if;
    v_recip := coalesce(p_target_participant_id, v_ally, p_actor_participant_id);

    -- Estouro: o leque escolheu "Executar Partículas de X".
    if coalesce(p_estourar, '') <> '' then
      v_out := v_out || public.combat_particles_burst(v_battle.id, p_actor_participant_id, v_recip,
        p_estourar, v_tier, coalesce((public.combat_participant_base(v_recip) ->> 'hp_max')::int, 0));
    end if;

    insert into battle_ability_cooldowns(battle_session_id, participant_id, ability_id, last_used_round)
      values (v_battle.id, p_actor_participant_id, p_ability_id, v_battle.round_number)
      on conflict (participant_id, ability_id) do update set last_used_round = excluded.last_used_round;
  end if;

  if v_actor->>'kind' = 'character' then
    update characters set ep_current = greatest(0, ep_current - v_cost) where id = (v_actor->>'ref')::uuid;
  else
    update enemy_instances set ep_current = greatest(0, ep_current - v_cost) where id = (v_actor->>'ref')::uuid;
  end if;

  perform public.combat_cleanup_summons(v_battle.id);

  v_result := jsonb_build_object(
    'action_id', p_action_id, 'actor', p_actor_participant_id, 'actor_name', v_actor->>'name',
    'ability_id', p_ability_id, 'ability_name', v_ability.name, 'tier', v_tier,
    'cost', v_cost, 'critico', coalesce(v_crit, false), 'ponto_vital', p_ponto_vital,
    'execution', v_exec, 'effects', v_out, 'area', v_area, 'targets', to_jsonb(v_targets));
  insert into battle_actions(id, battle_session_id, actor_participant_id, ability_id, kind, round_number, result)
    values (p_action_id, v_battle.id, p_actor_participant_id, p_ability_id, 'ability', v_battle.round_number, v_result);
  return v_result;
end;
$$;
revoke all on function public.combat_use_ability(uuid,uuid,uuid,uuid,uuid,boolean,text,uuid[]) from public, anon;
grant execute on function public.combat_use_ability(uuid,uuid,uuid,uuid,uuid,boolean,text,uuid[]) to authenticated;

-- ---------- 6. durações já salvas nas habilidades dobram (uma vez só) ----------
-- Invocação fica como está: ela já é "turnos do invocador" (ver gatilho acima).
do $$
begin
  if not exists (select 1 from public.app_migrations where id = '25_duracao_x2') then
    update public.abilities a
       set definition = jsonb_set(a.definition, '{effects}', (
             select jsonb_agg(case when x.e->>'kind' <> 'invocacao' and jsonb_typeof(x.e->'duration') = 'number'
                                   then jsonb_set(x.e, '{duration}', to_jsonb(least(40, (x.e->>'duration')::int * 2)))
                                   else x.e end order by x.i)
               from jsonb_array_elements(a.definition->'effects') with ordinality as x(e, i)))
     where a.definition is not null and jsonb_typeof(a.definition->'effects') = 'array'
       and jsonb_array_length(a.definition->'effects') > 0;
    insert into public.app_migrations(id) values ('25_duracao_x2');
  end if;
end $$;

-- ---------- 7. passar o turno: pula quem caiu e regenera a cada rodada nova ----------
create or replace function public.combat_next_turn(p_battle_id uuid, p_expected_index int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_battle battle_sessions;
  v_current uuid;
  v_count int;
  v_next int;
  v_wrap boolean := false;
  v_pid uuid;
  v_expired jsonb;
  v_ticks jsonb;
  v_gone jsonb;
  v_round int;
begin
  select * into v_battle from battle_sessions where id = p_battle_id and status = 'active' for update;
  if v_battle.id is null then raise exception 'Combate não está ativo.'; end if;
  if v_battle.current_turn_index <> p_expected_index then
    return jsonb_build_object('index', v_battle.current_turn_index, 'round', v_battle.round_number, 'skipped', true);
  end if;
  if not public.is_mestre() then raise exception 'Só o mestre passa o turno.'; end if;
  v_current := public.combat_current_participant(p_battle_id);

  -- 3.1: condições pagam em todos os alvos.
  v_ticks := public.combat_condition_tick_all(p_battle_id);

  -- 3.1: todos os efeitos da mesa perdem 1 turno (menos os aplicados neste turno).
  with expired as (
    delete from battle_effects
     where battle_session_id = p_battle_id and remaining_turns = 1 and not skip_next_tick
     returning target_participant_id, kind, attribute, element, label, condition_id
  ) select coalesce(jsonb_agg(jsonb_build_object('target',target_participant_id,'kind',kind,'attribute',attribute,
                                                 'element',element,'label',label,'condition',condition_id)), '[]'::jsonb)
      into v_expired from expired;
  update battle_effects set remaining_turns = remaining_turns - 1, updated_at = now()
   where battle_session_id = p_battle_id and remaining_turns > 1 and not skip_next_tick;
  update battle_effects set skip_next_tick = false where battle_session_id = p_battle_id and skip_next_tick;

  -- 3.1: invocações também contam a cada passe.
  with gone as (
    delete from battle_participants
     where battle_session_id = p_battle_id and summoner_participant_id is not null
       and not summon_fresh and summon_turns <= 1
    returning name
  ) select coalesce(jsonb_agg(name), '[]'::jsonb) into v_gone from gone;
  update battle_participants set summon_turns = summon_turns - 1
   where battle_session_id = p_battle_id and summoner_participant_id is not null and not summon_fresh;
  update battle_participants set summon_fresh = false
   where battle_session_id = p_battle_id and summoner_participant_id is not null and summon_fresh;
  perform public.combat_cleanup_summons(p_battle_id);

  -- Pedido de troca aberto morre com o turno.
  update battle_turn_swaps set status = 'cancelled', resolved_at = now()
   where battle_session_id = p_battle_id and status = 'pending';

  -- 3.1: avança pulando quem está a 0 PV (se todos caíram, para no seguinte).
  select count(*) into v_count from battle_participants where battle_session_id = p_battle_id and summoner_participant_id is null;
  v_count := greatest(1, v_count);
  v_next := v_battle.current_turn_index % v_count;
  for i in 1 .. v_count loop
    v_next := v_next + 1;
    if v_next >= v_count then v_next := 0; v_wrap := true; end if;
    select p.id into v_pid from battle_participants p
     where p.battle_session_id = p_battle_id and p.summoner_participant_id is null
     order by p.initiative_total desc, p.name collate "C", p.id offset v_next limit 1;
    exit when coalesce((public.combat_participant_base(v_pid) ->> 'hp')::int, 1) > 0;
  end loop;
  v_round := v_battle.round_number + case when v_wrap then 1 else 0 end;
  update battle_sessions set current_turn_index = v_next, round_number = v_round where id = p_battle_id;

  -- 3.1: rodada nova: elementalista vivo recupera 10% da energia e 3% da vida.
  if v_wrap then
    update characters c
       set ep_current = least(300 + c.intellect*100 + c.level*8, c.ep_current + round((300 + c.intellect*100 + c.level*8) * 0.10)),
           hp_current = least(500 + c.resistance*150 + c.level*10, c.hp_current + round((500 + c.resistance*150 + c.level*10) * 0.03))
      from battle_participants p
     where p.battle_session_id = p_battle_id and p.character_id = c.id and c.hp_current > 0;
  end if;

  insert into battle_actions(id, battle_session_id, actor_participant_id, kind, round_number, result)
    values (gen_random_uuid(), p_battle_id, v_current, 'turn', v_battle.round_number,
            jsonb_build_object('ended', v_current, 'expired', v_expired, 'ticks', v_ticks, 'summons_gone', v_gone, 'regen', v_wrap));
  return jsonb_build_object('index', v_next, 'round', v_round, 'expired', v_expired, 'ticks', v_ticks,
                            'summons_gone', v_gone, 'regen', v_wrap);
end;
$$;
revoke all on function public.combat_next_turn(uuid,int) from public, anon;
grant execute on function public.combat_next_turn(uuid,int) to authenticated;

commit;
