-- ============================================================
-- BETA 3.5 - VTT: reação, invocações com turno, desenhos do mestre
-- ============================================================
-- Aplicar depois do 29. Pode rodar mais de uma vez.
--
-- 1. Reação: cada participante pode reagir UMA vez por rodada (battle_reactions).
--    combat_react() grava e o Realtime avisa a mesa inteira.
-- 2. Invocações: ganham um turno provisório logo depois do dono. O primeiro
--    "Próximo turno" abre a vez delas (battle_sessions.summon_phase); só elas agem
--    (o ataque da invocação, uma vez cada); o segundo segue a fila.
-- 3. Desenhos do mestre (círculo, retângulo) salvos na mesa: battle_drawings.

begin;

-- ---------- 1. reação ----------
create table if not exists public.battle_reactions (
  id uuid primary key default gen_random_uuid(),
  battle_session_id uuid not null references public.battle_sessions(id) on delete cascade,
  participant_id uuid not null references public.battle_participants(id) on delete cascade,
  round_number int not null,
  created_at timestamptz not null default now(),
  unique (battle_session_id, participant_id, round_number)
);
alter table public.battle_reactions enable row level security;
drop policy if exists battle_reactions_read on public.battle_reactions;
create policy battle_reactions_read on public.battle_reactions for select to authenticated using (true);

create or replace function public.combat_react(p_participant uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_battle battle_sessions;
  v_part battle_participants;
begin
  select * into v_part from battle_participants where id = p_participant;
  if v_part.id is null then raise exception 'Participante não está no combate.'; end if;
  select * into v_battle from battle_sessions where id = v_part.battle_session_id and status = 'active';
  if v_battle.id is null then raise exception 'Combate não está ativo.'; end if;
  if not public.combat_controls(p_participant) then raise exception 'Você não controla este personagem.'; end if;
  if coalesce((public.combat_participant_base(p_participant) ->> 'hp')::int, 1) <= 0 then
    raise exception 'Quem caiu não reage.';
  end if;
  begin
    insert into battle_reactions(battle_session_id, participant_id, round_number)
      values (v_battle.id, p_participant, v_battle.round_number);
  exception when unique_violation then
    raise exception 'Reação já usada nesta rodada.';
  end;
  return jsonb_build_object('participant', p_participant, 'name', v_part.name, 'round', v_battle.round_number);
end;
$$;
revoke all on function public.combat_react(uuid) from public, anon;
grant execute on function public.combat_react(uuid) to authenticated;

-- ---------- 2. invocações com turno provisório ----------
alter table public.battle_sessions add column if not exists summon_phase uuid;

create or replace function public.combat_action_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'ability' then
    -- 3.5: no turno provisório das invocações, só elas agem.
    if exists (select 1 from battle_sessions s where s.id = new.battle_session_id and s.summon_phase is not null)
       and exists (select 1 from battle_participants p where p.id = new.actor_participant_id and p.summoner_participant_id is null) then
      raise exception 'Vez das invocações: só elas agem agora. O mestre passa o turno em seguida.';
    end if;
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


create or replace function public.combat_summon_attack(p_action_id uuid, p_summon_id uuid, p_target_participant_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  v_battle battle_sessions;
  v_existing battle_actions;
  v_summon battle_participants;
  v_owner jsonb;
  v_target jsonb;
  v_scaler int;
  v_raw int;
  v_out jsonb;
  v_result jsonb;
begin
  if p_action_id is null then raise exception 'Ação sem identificador.'; end if;

  select b.* into v_battle from battle_sessions b
    join battle_participants bp on bp.battle_session_id = b.id
   where bp.id = p_summon_id and b.status = 'active'
   for update of b;
  if v_battle.id is null then raise exception 'Combate não está ativo.'; end if;

  select * into v_existing from battle_actions where id = p_action_id;
  if found then
    if v_existing.actor_participant_id is distinct from p_summon_id then raise exception 'Identificador de ação já usado.'; end if;
    return v_existing.result;
  end if;

  select * into v_summon from battle_participants where id = p_summon_id;
  if v_summon.summoner_participant_id is null then raise exception 'Este participante não é uma invocação.'; end if;
  if not public.combat_controls(p_summon_id) then raise exception 'Você não controla esta invocação.'; end if;
  -- 3.5: a invocação age no turno provisório dela (aberto pelo mestre depois do turno do dono).
  if v_battle.summon_phase is distinct from v_summon.summoner_participant_id then
    raise exception 'A invocação age na vez dela: espere o mestre abrir o turno das invocações.';
  end if;
  if v_summon.summon_hp <= 0 then raise exception 'A invocação caiu.'; end if;
  if exists (select 1 from battle_actions
              where battle_session_id = v_battle.id and actor_participant_id = p_summon_id
                and round_number = v_battle.round_number) then
    raise exception 'Esta invocação já atacou neste turno.';
  end if;
  if not exists (select 1 from battle_participants where id = p_target_participant_id and battle_session_id = v_battle.id) then
    raise exception 'Alvo não está neste combate.';
  end if;

  v_owner := public.combat_participant_base(v_summon.summoner_participant_id);
  v_target := public.combat_participant_base(p_target_participant_id);
  if v_summon.side = v_target ->> 'side' then raise exception 'Sem fogo amigo: escolha um adversário.'; end if;

  -- Ataque básico do invocador x 0,6 / 1,0 / 1,5 (Comum / Especial / Suprema).
  v_scaler := public.combat_effective_attr(v_summon.summoner_participant_id, 'attack');
  v_raw := round((3 + public.combat_roll_sum(least(200, greatest(1, v_scaler) * 10), 2)) * 1.8
    * (case v_summon.summon_tier when 'suprema' then 1.5 when 'especial' then 1.0 else 0.6 end)
    * (case when v_owner ->> 'kind' = 'enemy' then (case v_owner ->> 'tier' when 'elite' then 0.9 when 'boss' then 1.1 else 0.7 end) else 1 end));
  v_out := jsonb_build_array(public.combat_apply_damage(p_target_participant_id, v_raw));
  perform public.combat_cleanup_summons(v_battle.id);

  v_result := jsonb_build_object('action_id', p_action_id, 'actor', p_summon_id,
    'actor_name', v_summon.name, 'ability_name', 'Ataque da invocação', 'tier', v_summon.summon_tier, 'cost', 0,
    'invocacao', true, 'summoner', v_summon.summoner_participant_id, 'critico', false, 'ponto_vital', false,
    'execution', null, 'effects', v_out);
  insert into battle_actions(id, battle_session_id, actor_participant_id, ability_id, kind, round_number, result)
    values (p_action_id, v_battle.id, p_summon_id, null, 'ability', v_battle.round_number, v_result);
  return v_result;
end;
$fn$;
revoke all on function public.combat_summon_attack(uuid,uuid,uuid) from public, anon;
grant execute on function public.combat_summon_attack(uuid,uuid,uuid) to authenticated;

-- ---------- mover token: invocação move no turno do invocador ----------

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

  -- 3.5: turno provisório das invocações. Se quem está na vez tem invocação viva,
  -- o primeiro "Próximo turno" abre a vez delas (o dono ataca com cada uma);
  -- o segundo segue a fila normalmente.
  if v_battle.summon_phase is null and exists (
       select 1 from battle_participants
        where battle_session_id = p_battle_id and summoner_participant_id = v_current and summon_hp > 0) then
    update battle_sessions set summon_phase = v_current where id = p_battle_id;
    return jsonb_build_object('index', v_battle.current_turn_index, 'round', v_battle.round_number,
                              'summon_phase', v_current, 'ticks', '[]'::jsonb);
  end if;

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
  update battle_sessions set current_turn_index = v_next, round_number = v_round, summon_phase = null where id = p_battle_id;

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

-- ---------- 3. desenhos do mestre ----------
create table if not exists public.battle_drawings (
  id uuid primary key default gen_random_uuid(),
  battle_session_id uuid not null references public.battle_sessions(id) on delete cascade,
  shape text not null check (shape in ('circulo', 'retangulo')),
  x double precision not null, y double precision not null,
  w double precision not null, h double precision not null,
  color text not null default '#c4b5fd' check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now()
);
alter table public.battle_drawings enable row level security;
drop policy if exists battle_drawings_read on public.battle_drawings;
create policy battle_drawings_read on public.battle_drawings for select to authenticated using (true);
drop policy if exists battle_drawings_mestre on public.battle_drawings;
create policy battle_drawings_mestre on public.battle_drawings for all to authenticated
  using (is_mestre()) with check (is_mestre());

-- Realtime: reação e desenhos chegam na hora para a mesa.
do $$
declare t text;
begin
  foreach t in array array['battle_reactions', 'battle_drawings'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

commit;
