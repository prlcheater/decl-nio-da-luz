-- Beta 5.11: escudos de inimigo (elemental ou de energia) e reação por equipe.
-- Aplicar depois do 47. Pode rodar mais de uma vez: não mexe no escudo que o mestre já
-- configurou numa ficha nem nas reações já registradas.
--
-- 1. Escudo do inimigo (definido na ficha pelo mestre):
--      Elemental: um elemento (ex.: Ignis) e uma fraqueza (ex.: Marine).
--        Fraqueza: o escudo perde o dobro.
--        Mesmo elemento do escudo: não faz nada, nem no escudo nem na vida.
--        Ataque básico e outros elementos: dano normal.
--      Energia (cinza): todo golpe faz 75% no escudo; nenhum elemento é melhor ou pior.
--    Enquanto houver escudo, a vida fica protegida. O que sobrar do golpe que quebra o
--    escudo passa para a vida. O escudo começa cheio em cada inimigo posto em combate.
-- 2. Reação por equipe:
--      Cada lado tem, por rodada, metade dos seus membros em reações (6 jogadores: 3).
--      Quem reagiu numa rodada descansa na seguinte.
--      Reagir custa 5% da energia máxima.
--      Reações extras dadas por habilidade não gastam a cota da equipe nem o descanso.

begin;

do $$ begin
  if to_regprocedure('public.combat_reaction_head(uuid)') is null then raise exception 'Rode antes o patch 47.'; end if;
end $$;

-- ---------- 1. Escudo ----------
alter table public.enemies add column if not exists shield_tipo text not null default 'nenhum';
alter table public.enemies add column if not exists shield_elemento text;
alter table public.enemies add column if not exists shield_fraqueza text;
alter table public.enemies add column if not exists shield_max int not null default 0;
alter table public.enemy_instances add column if not exists shield_current int;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'enemies_shield_coerente' and conrelid = 'public.enemies'::regclass) then
    alter table public.enemies add constraint enemies_shield_coerente check (
      shield_max >= 0 and (
        (shield_tipo = 'nenhum' and shield_max = 0 and shield_elemento is null and shield_fraqueza is null)
        or (shield_tipo = 'fisico' and shield_max > 0 and shield_elemento is null and shield_fraqueza is null)
        or (shield_tipo = 'elemental' and shield_max > 0 and shield_elemento is not null and shield_fraqueza is not null
            and shield_elemento in ('Élix','Gaia','Galeo','Glácis','Granite','Ignis','Marine','Umbra','Lexus')
            and shield_fraqueza in ('Élix','Gaia','Galeo','Glácis','Granite','Ignis','Marine','Umbra','Lexus')
            and shield_elemento <> shield_fraqueza)));
  end if;
end $$;

-- Inimigo novo em combate: escudo cheio.
create or replace function public.enemy_shield_inicial() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.shield_current is null then
    select shield_max into new.shield_current from enemies where id = new.enemy_id;
  end if;
  new.shield_current := greatest(0, coalesce(new.shield_current, 0));
  return new;
end $$;
drop trigger if exists enemy_shield_inicial on public.enemy_instances;
create trigger enemy_shield_inicial before insert on public.enemy_instances
  for each row execute function public.enemy_shield_inicial();

-- O mestre mudou o escudo na ficha: os inimigos ativos dessa ficha recomeçam com o novo.
create or replace function public.enemy_shield_ficha() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update enemy_instances set shield_current = new.shield_max where enemy_id = new.id and status = 'active';
  return new;
end $$;
drop trigger if exists enemy_shield_ficha on public.enemies;
create trigger enemy_shield_ficha after update of shield_tipo, shield_elemento, shield_fraqueza, shield_max on public.enemies
  for each row when (old.shield_tipo is distinct from new.shield_tipo or old.shield_elemento is distinct from new.shield_elemento
                     or old.shield_fraqueza is distinct from new.shield_fraqueza or old.shield_max is distinct from new.shield_max)
  execute function public.enemy_shield_ficha();

update public.enemy_instances i set shield_current = e.shield_max
  from public.enemies e where e.id = i.enemy_id and i.shield_current is null;

revoke all on function public.enemy_shield_inicial() from public, anon, authenticated;
revoke all on function public.enemy_shield_ficha() from public, anon, authenticated;

-- Quanto do golpe vai para o escudo: Fraqueza x2, mesmo elemento x0, energia x0,75.
-- p_elemento vazio = ataque básico, invocação ou dano contínuo (neutro).
create or replace function public.combat_shield_mult(p_tipo text, p_escudo text, p_fraqueza text, p_elemento text)
returns numeric language sql immutable as $$
  select case
    when p_tipo = 'fisico' then 0.75
    when p_tipo <> 'elemental' then 1
    when coalesce(p_elemento, '') = '' then 1
    when p_elemento = p_fraqueza then 2
    when p_elemento = p_escudo then 0
    else 1 end::numeric;
$$;

create or replace function public.combat_damage_core(p_recipient uuid, p_raw integer, p_skip_mitigation boolean, p_skip_barrier boolean)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_rec jsonb; v_res int; v_mit int := 0; v_raw int; v_after int; v_absorbed int; v_loss int;
  v_barrier battle_effects;
  v_el text := nullif(current_setting('combat.elemento', true), '');
  v_inst enemy_instances; v_en enemies; v_mult numeric; v_eff int;
  v_sh_hit int := 0; v_sh_after int; v_broke boolean := false; v_immune boolean := false; v_has_shield boolean := false;
begin
  -- O elemento vale só para este golpe.
  perform set_config('combat.elemento', '', true);
  v_rec := public.combat_participant_base(p_recipient);
  -- Fragilidade: +10% por acúmulo.
  v_raw := round(p_raw * (1 + public.combat_flag_sum(p_recipient, 'incomingDamagePct')));
  if not p_skip_mitigation then
    v_res := public.combat_effective_attr(p_recipient, 'resistance');
    v_mit := public.combat_roll_sum(public.combat_pool_size(v_res), 10) + v_res;
  end if;
  v_after := greatest(0, v_raw - v_mit);
  if not p_skip_barrier then
    select * into v_barrier from battle_effects where target_participant_id = p_recipient and kind = 'barreira' for update;
  end if;
  v_absorbed := least(coalesce(v_barrier.amount, 0), v_after);
  if v_absorbed > 0 then
    if v_barrier.amount - v_absorbed > 0 then
      update battle_effects set amount = amount - v_absorbed, updated_at = now() where id = v_barrier.id;
    else
      delete from battle_effects where id = v_barrier.id;
    end if;
  end if;
  v_loss := v_after - v_absorbed;

  -- 5.11: escudo do inimigo, antes da vida.
  if v_rec->>'kind' = 'enemy' then
    select * into v_inst from enemy_instances where id = (v_rec->>'ref')::uuid for update;
    select * into v_en from enemies where id = v_inst.enemy_id;
    if coalesce(v_inst.shield_current, 0) > 0 and v_en.shield_tipo in ('elemental','fisico') then
      v_has_shield := true;
      v_mult := public.combat_shield_mult(v_en.shield_tipo, v_en.shield_elemento, v_en.shield_fraqueza, v_el);
      if v_mult = 0 then
        v_immune := true;
        v_loss := 0;
      else
        v_eff := round(v_loss * v_mult);
        v_sh_hit := least(v_inst.shield_current, v_eff);
        v_broke := v_sh_hit >= v_inst.shield_current;
        -- O que sobra do golpe que quebra volta à escala normal e vai para a vida.
        v_loss := case when v_broke then greatest(0, round((v_eff - v_sh_hit) / v_mult)::int) else 0 end;
        update enemy_instances set shield_current = shield_current - v_sh_hit where id = v_inst.id;
      end if;
      v_sh_after := v_inst.shield_current - v_sh_hit;
    end if;
  end if;

  if v_rec->>'kind' = 'character' then
    update characters set hp_current = greatest(0, hp_current - v_loss) where id = (v_rec->>'ref')::uuid;
  elsif v_rec->>'kind' = 'summon' then
    update battle_participants set summon_hp = greatest(0, summon_hp - v_loss) where id = p_recipient;
  else
    update enemy_instances set hp_current = greatest(0, hp_current - v_loss) where id = (v_rec->>'ref')::uuid;
  end if;
  return jsonb_build_object('kind','dano','target',p_recipient,'target_name',v_rec->>'name','raw',v_raw,
    'mitigation',v_mit,'absorbed',v_absorbed,'hp_loss',v_loss,'hp_before',(v_rec->>'hp')::int,
    'barrier_source',case when v_absorbed > 0 then v_barrier.source_participant_id end,
    'hp_after',greatest(0,(v_rec->>'hp')::int - v_loss),'hp_max',(v_rec->>'hp_max')::int)
    || case when v_has_shield then jsonb_build_object('shield_hit', v_sh_hit, 'shield_after', v_sh_after,
         'shield_max', v_en.shield_max, 'shield_broke', v_broke, 'shield_immune', v_immune,
         'shield_tipo', v_en.shield_tipo, 'shield_elemento', v_en.shield_elemento) else '{}'::jsonb end;
end;
$function$;

-- A habilidade diz ao escudo qual é o elemento do golpe. Aceita formatações diferentes do texto.
do $$
declare
  v_oid oid;
  v_def text;
  v_hit text;
  v_pos int;
  v_n int;
begin
  select count(*), min(p.oid::text)::oid into v_n, v_oid
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'combat_use_ability';
  if v_n <> 1 then raise exception 'Patch 48: esperava uma função combat_use_ability, achei %. Nada foi alterado.', v_n; end if;
  v_def := replace(pg_get_functiondef(v_oid), chr(13), '');
  if v_def like '%combat.elemento%' then return; end if;
  select count(*) into v_n from regexp_matches(v_def, 'v_item\s*:=\s*public\.combat_hit\(', 'g');
  if v_n <> 1 then raise exception 'Patch 48: não reconheci o golpe da habilidade (% trechos). Nada foi alterado.', v_n; end if;
  v_hit := substring(v_def from 'v_item\s*:=\s*public\.combat_hit\(');
  v_pos := strpos(v_def, v_hit);
  v_def := left(v_def, v_pos - 1) || 'perform set_config(''combat.elemento'', coalesce(e->>''element'', ''''), true); '
           || substr(v_def, v_pos);
  execute v_def;
end $$;

-- ---------- 2. Reação por equipe ----------
alter table public.battle_reactions add column if not exists bonus boolean not null default false;

create or replace function public.combat_open_reaction(p_battle battle_sessions, p_participant uuid, p_closed boolean)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_side text;
  v_base int;
  v_members int;
  v_pool int;
  v_mine int; v_team int; v_bonus_used int; v_all int;
  v_extra int;
  v_rested boolean;
  v_bonus boolean;
  v_seq bigint;
begin
  select side into v_side from battle_participants where id = p_participant;
  v_base := case public.combat_participant_base(p_participant) ->> 'tier' when 'boss' then 3 when 'elite' then 2 else 1 end;
  select count(*) into v_members from battle_participants
   where battle_session_id = p_battle.id and side = v_side and summoner_participant_id is null;
  v_pool := greatest(1, ceil(v_members / 2.0)::int);
  select count(*) filter (where r.participant_id = p_participant and not r.bonus),
         count(*) filter (where not r.bonus),
         count(*) filter (where r.participant_id = p_participant and r.bonus),
         count(*) filter (where r.participant_id = p_participant)
    into v_mine, v_team, v_bonus_used, v_all
    from battle_reactions r join battle_participants bp on bp.id = r.participant_id
   where r.battle_session_id = p_battle.id and r.round_number = p_battle.round_number and bp.side = v_side;
  v_rested := not exists (select 1 from battle_reactions where battle_session_id = p_battle.id and participant_id = p_participant
                           and round_number = p_battle.round_number - 1 and not bonus);
  v_extra := coalesce((select extra from battle_reaction_bonus where participant_id = p_participant and until_round >= p_battle.round_number), 0);
  if v_rested and v_mine < v_base and v_team < v_pool then
    v_bonus := false;
  elsif v_bonus_used < v_extra then
    v_bonus := true;
  elsif not v_rested then
    raise exception 'Reagiu na rodada passada: descansa nesta.';
  elsif v_mine >= v_base then
    raise exception '%', case when v_base = 1 then 'Reação já usada nesta rodada.' else 'Todas as reações desta rodada já foram usadas.' end;
  else
    raise exception 'A equipe já usou as % reações desta rodada.', v_pool;
  end if;
  insert into battle_reactions(battle_session_id, participant_id, round_number, slot, turn_index, closed, bonus)
    values (p_battle.id, p_participant, p_battle.round_number, v_all + 1, p_battle.current_turn_index, p_closed, v_bonus)
    returning seq into v_seq;
  return jsonb_build_object('participant', p_participant, 'round', p_battle.round_number,
    'used', v_all + 1, 'total', v_base + v_extra, 'turn', p_battle.current_turn_index, 'seq', v_seq,
    'bonus', v_bonus, 'team_used', v_team + case when v_bonus then 0 else 1 end, 'team_total', v_pool);
end;
$function$;

create or replace function public.combat_react(p_participant uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_battle battle_sessions;
  v_part battle_participants;
  v_base jsonb;
  v_cost int;
  v_out jsonb;
begin
  select * into v_part from battle_participants where id = p_participant;
  if v_part.id is null then raise exception 'Participante não está no combate.'; end if;
  select * into v_battle from battle_sessions where id = v_part.battle_session_id and status = 'active' for update;
  if v_battle.id is null then raise exception 'Combate não está ativo.'; end if;
  if not public.combat_controls(p_participant) then raise exception 'Você não controla este personagem.'; end if;
  if v_part.summoner_participant_id is not null then raise exception 'Invocação não reage: ela age no turno do dono.'; end if;
  if public.combat_current_participant(v_battle.id) = p_participant then raise exception 'Já é a vez deste personagem.'; end if;
  v_base := public.combat_participant_base(p_participant);
  if coalesce((v_base ->> 'hp')::int, 1) <= 0 then raise exception 'Quem caiu não reage.'; end if;
  if public.combat_has_flag(p_participant, 'blocksAction') then
    raise exception 'Incapacitado: tente se soltar antes de reagir.';
  end if;
  if exists (select 1 from battle_reactions where battle_session_id = v_battle.id and participant_id = p_participant
              and round_number = v_battle.round_number and turn_index = v_battle.current_turn_index
              and not closed and not (basic_used and ability_used)) then
    raise exception 'Já está na fila de reação.';
  end if;
  -- 5.11: reagir custa 5% da energia máxima.
  v_cost := ceil(coalesce((v_base ->> 'ep_max')::numeric, 0) * 0.05)::int;
  if coalesce((v_base ->> 'ep')::int, 0) < v_cost then
    raise exception 'Energia insuficiente para reagir (precisa de %).', v_cost;
  end if;
  v_out := public.combat_open_reaction(v_battle, p_participant, false);
  if v_base ->> 'kind' = 'character' then
    update characters set ep_current = greatest(0, ep_current - v_cost) where id = (v_base ->> 'ref')::uuid;
  elsif v_base ->> 'kind' = 'enemy' then
    update enemy_instances set ep_current = greatest(0, ep_current - v_cost) where id = (v_base ->> 'ref')::uuid;
  end if;
  return v_out || jsonb_build_object('name', v_part.name, 'cost', v_cost);
end;
$function$;

revoke all on function public.combat_shield_mult(text, text, text, text) from public, anon, authenticated;
revoke all on function public.combat_damage_core(uuid, integer, boolean, boolean) from public, anon, authenticated;
revoke all on function public.combat_open_reaction(battle_sessions, uuid, boolean) from public, anon, authenticated;
revoke all on function public.combat_react(uuid) from public, anon;
grant execute on function public.combat_react(uuid) to authenticated;

commit;
