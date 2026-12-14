-- ============================================================
-- BETA 3.1 - Duração contada no "passar turno" do mestre e troca de turno
-- ============================================================
-- Aplicar depois do 23. Pode rodar mais de uma vez.
--
-- 1. Duração global: TODA vez que o mestre passa o turno, todos os efeitos
--    (buff, debuff, marca, condição, partícula) e todas as invocações perdem
--    1 turno, e toda condição de dano/cura paga 1 vez, em qualquer alvo.
--    Antes contava só no turno do próprio alvo.
--    O passe que encerra o turno em que o efeito foi aplicado (ou renovado)
--    não conta: "3 turnos" = os 3 passes seguintes. Assim um efeito de 1 turno
--    não some antes de alguém agir.
-- 2. Troca de turno: na sua vez, antes de agir, o jogador pede para trocar com
--    um aliado que ainda vai jogar nesta rodada. O aliado aceita ou recusa.
--    Uma troca por rodada para cada participante envolvido.

begin;

-- ---------- 1.a efeitos aplicados/renovados pulam o passe atual ----------
create or replace function public.combat_effect_fresh() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' or coalesce(new.remaining_turns, 0) > coalesce(old.remaining_turns, 0) then
    new.skip_next_tick := true;
  end if;
  return new;
end;
$$;
drop trigger if exists battle_effects_fresh on public.battle_effects;
create trigger battle_effects_fresh before insert or update on public.battle_effects
  for each row execute function public.combat_effect_fresh();

-- ---------- 1.b invocação recém-criada pula o passe atual ----------
alter table public.battle_participants add column if not exists summon_fresh boolean not null default true;

-- ---------- 1.c condições pagam em todos os alvos a cada passe ----------
create or replace function public.combat_condition_tick_all(p_battle_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_cond battle_effects;
  v_base jsonb;
  v_hp_max int;
  v_raw int;
  v_heal int;
  v_done jsonb := '[]'::jsonb;
begin
  for v_cond in
    select * from battle_effects
     where battle_session_id = p_battle_id and kind = 'condicao'
       and coalesce(tick, '') in ('inicio_turno', 'fim_turno') and not skip_next_tick
     order by target_participant_id, id
     for update
  loop
    v_base := public.combat_participant_base(v_cond.target_participant_id);
    v_hp_max := coalesce((v_base ->> 'hp_max')::int, 0);
    continue when v_hp_max <= 0 or coalesce((v_base ->> 'hp')::int, 0) <= 0;

    v_raw := round(coalesce(v_cond.pct_hp, 0) * v_cond.stacks * v_hp_max)
           + coalesce(v_cond.per_turn_flat, 0) * v_cond.stacks;
    if coalesce((v_cond.flags ->> 'escalating')::boolean, false) then
      v_raw := round(v_raw * (1 + least(coalesce(v_cond.applied_ticks, 0), 3)));
    end if;

    if coalesce((v_cond.flags ->> 'beneficial')::boolean, false) then
      v_heal := greatest(0, least(v_hp_max, (v_base ->> 'hp')::int + v_raw) - (v_base ->> 'hp')::int);
      if v_heal > 0 then
        if (v_base ->> 'kind') = 'character' then
          update characters set hp_current = least(500 + resistance * 150 + level * 10, hp_current + v_heal)
           where id = (v_base ->> 'ref')::uuid;
        else
          update enemy_instances set hp_current = least(v_hp_max, hp_current + v_heal)
           where id = (v_base ->> 'ref')::uuid;
        end if;
        v_done := v_done || jsonb_build_object('condition', v_cond.condition_id, 'target', v_cond.target_participant_id, 'healed', v_heal);
      end if;
    elsif v_raw > 0 then
      v_done := v_done || (public.combat_apply_damage(v_cond.target_participant_id, v_raw)
        || jsonb_build_object('condition', v_cond.condition_id, 'stacks', v_cond.stacks));
    end if;

    -- Coluna própria: o gatilho de "fresco" só olha remaining_turns.
    update battle_effects set applied_ticks = coalesce(applied_ticks, 0) + 1 where id = v_cond.id;
  end loop;
  return v_done;
end;
$$;
revoke all on function public.combat_condition_tick_all(uuid) from public, anon, authenticated;

-- ---------- 2. pedidos de troca de turno ----------
create table if not exists public.battle_turn_swaps (
  id uuid primary key default gen_random_uuid(),
  battle_session_id uuid not null references public.battle_sessions(id) on delete cascade,
  round_number int not null,
  from_participant_id uuid not null references public.battle_participants(id) on delete cascade,
  to_participant_id uuid not null references public.battle_participants(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists battle_turn_swaps_battle on public.battle_turn_swaps (battle_session_id, round_number);

alter table public.battle_turn_swaps enable row level security;
drop policy if exists battle_turn_swaps_select on public.battle_turn_swaps;
create policy battle_turn_swaps_select on public.battle_turn_swaps for select to authenticated using (true);
-- Escrita só pelas funções abaixo (security definer).

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'battle_turn_swaps') then
    alter publication supabase_realtime add table public.battle_turn_swaps;
  end if;
end $$;

-- Posição de um participante na ordem da rodada (mesma ordenação de combat_current_participant).
create or replace function public.combat_order_index(p_battle uuid, p_participant uuid)
returns int language sql stable security definer set search_path = public as $$
  select (n - 1)::int from (
    select p.id, row_number() over (order by p.initiative_total desc, p.name collate "C", p.id) as n
      from battle_participants p
     where p.battle_session_id = p_battle and p.summoner_participant_id is null) o
   where o.id = p_participant;
$$;
revoke all on function public.combat_order_index(uuid, uuid) from public, anon, authenticated;

create or replace function public.combat_swap_request(p_battle_id uuid, p_target uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_battle battle_sessions;
  v_current uuid;
  v_target battle_participants;
  v_count int;
  v_id uuid;
begin
  select * into v_battle from battle_sessions where id = p_battle_id and status = 'active' for update;
  if v_battle.id is null then raise exception 'Combate não está ativo.'; end if;
  v_current := public.combat_current_participant(p_battle_id);
  if v_current is null or not public.combat_controls(v_current) then raise exception 'Só dá para trocar na sua vez.'; end if;

  select * into v_target from battle_participants where id = p_target and battle_session_id = p_battle_id;
  if v_target.id is null or v_target.id = v_current then raise exception 'Escolha outro aliado.'; end if;
  if v_target.character_id is null or v_target.summoner_participant_id is not null then
    raise exception 'Só dá para trocar com um elementalista.';
  end if;
  if v_target.side <> (select side from battle_participants where id = v_current) then
    raise exception 'Só dá para trocar com um aliado.';
  end if;
  if coalesce((public.combat_participant_base(p_target) ->> 'hp')::int, 0) <= 0 then
    raise exception 'Esse aliado está fora de combate.';
  end if;

  select count(*) into v_count from battle_participants
   where battle_session_id = p_battle_id and summoner_participant_id is null;
  if public.combat_order_index(p_battle_id, p_target) <= v_battle.current_turn_index % greatest(1, v_count) then
    raise exception 'Esse aliado já jogou nesta rodada.';
  end if;
  if exists (select 1 from battle_actions where battle_session_id = p_battle_id and actor_participant_id = v_current
              and round_number = v_battle.round_number and kind = 'ability') then
    raise exception 'Só dá para trocar antes de agir.';
  end if;
  if exists (select 1 from battle_turn_swaps where battle_session_id = p_battle_id and round_number = v_battle.round_number
              and status = 'accepted'
              and (from_participant_id in (v_current, p_target) or to_participant_id in (v_current, p_target))) then
    raise exception 'Cada um troca de turno só uma vez por rodada.';
  end if;

  -- Um pedido aberto por vez: o novo substitui o anterior.
  update battle_turn_swaps set status = 'cancelled', resolved_at = now()
   where battle_session_id = p_battle_id and status = 'pending';
  insert into battle_turn_swaps (battle_session_id, round_number, from_participant_id, to_participant_id)
    values (p_battle_id, v_battle.round_number, v_current, p_target) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.combat_swap_request(uuid, uuid) from public, anon;
grant execute on function public.combat_swap_request(uuid, uuid) to authenticated;

create or replace function public.combat_swap_answer(p_swap_id uuid, p_accept boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_swap battle_turn_swaps;
  v_battle battle_sessions;
  v_a int;
  v_b int;
begin
  select * into v_swap from battle_turn_swaps where id = p_swap_id;
  if v_swap.id is null then raise exception 'Pedido inexistente.'; end if;
  select * into v_battle from battle_sessions where id = v_swap.battle_session_id for update;
  select * into v_swap from battle_turn_swaps where id = p_swap_id for update;
  if v_swap.status <> 'pending' then return jsonb_build_object('status', v_swap.status); end if;

  -- Quem pediu pode desistir; quem recebeu responde.
  if not public.combat_controls(v_swap.to_participant_id) then
    if public.combat_controls(v_swap.from_participant_id) and not p_accept then
      update battle_turn_swaps set status = 'cancelled', resolved_at = now() where id = p_swap_id;
      return jsonb_build_object('status', 'cancelled');
    end if;
    raise exception 'Esse pedido não é para você.';
  end if;

  if not p_accept then
    update battle_turn_swaps set status = 'declined', resolved_at = now() where id = p_swap_id;
    return jsonb_build_object('status', 'declined');
  end if;

  if v_battle.status <> 'active' or v_battle.round_number <> v_swap.round_number
     or public.combat_current_participant(v_battle.id) is distinct from v_swap.from_participant_id then
    update battle_turn_swaps set status = 'cancelled', resolved_at = now() where id = p_swap_id;
    raise exception 'O turno já passou.';
  end if;

  -- Troca as iniciativas: a vez passa a ser do aliado e quem pediu joga no lugar dele.
  select initiative_total into v_a from battle_participants where id = v_swap.from_participant_id;
  select initiative_total into v_b from battle_participants where id = v_swap.to_participant_id;
  -- Quem pede vem antes na ordem (v_a >= v_b). Empate: o aliado fica com v_a + 1.
  update battle_participants set initiative_total = v_b where id = v_swap.from_participant_id;
  update battle_participants set initiative_total = case when v_a = v_b then v_a + 1 else v_a end
   where id = v_swap.to_participant_id;
  if public.combat_current_participant(v_battle.id) is distinct from v_swap.to_participant_id then
    raise exception 'Iniciativas empatadas: peça ao mestre para ajustar a ordem.';
  end if;
  update battle_turn_swaps set status = 'accepted', resolved_at = now() where id = p_swap_id;
  return jsonb_build_object('status', 'accepted');
end;
$$;
revoke all on function public.combat_swap_answer(uuid, boolean) from public, anon;
grant execute on function public.combat_swap_answer(uuid, boolean) to authenticated;

-- ---------- 3. passar o turno: tudo conta em todos ----------
create or replace function public.combat_next_turn(p_battle_id uuid, p_expected_index int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_battle battle_sessions;
  v_current uuid;
  v_count int;
  v_next int;
  v_expired jsonb;
  v_ticks jsonb;
  v_gone jsonb;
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

  select count(*) into v_count from battle_participants where battle_session_id = p_battle_id and summoner_participant_id is null;
  v_next := (v_battle.current_turn_index + 1) % greatest(1, v_count);
  update battle_sessions set current_turn_index = v_next,
         round_number = case when v_next = 0 then round_number + 1 else round_number end
   where id = p_battle_id;

  insert into battle_actions(id, battle_session_id, actor_participant_id, kind, round_number, result)
    values (gen_random_uuid(), p_battle_id, v_current, 'turn', v_battle.round_number,
            jsonb_build_object('ended', v_current, 'expired', v_expired, 'ticks', v_ticks, 'summons_gone', v_gone));
  return jsonb_build_object('index', v_next, 'expired', v_expired, 'ticks', v_ticks, 'summons_gone', v_gone);
end;
$$;
revoke all on function public.combat_next_turn(uuid,int) from public, anon;
grant execute on function public.combat_next_turn(uuid,int) to authenticated;

commit;
