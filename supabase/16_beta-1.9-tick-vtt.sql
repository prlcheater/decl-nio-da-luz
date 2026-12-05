-- ============================================================
-- BETA 1.9 - Tick das condicoes devolve os numeros flutuantes
-- ============================================================
-- Aplicar depois de 15. Substitui SOMENTE combat_next_turn: agora ele devolve
-- "ticks" com o que o dano continuo aplicou no alvo (o VTT usa esses numeros
-- para os toasts flutuantes). Pode rodar mais de uma vez.

begin;

create or replace function public.combat_next_turn(p_battle_id uuid, p_expected_index int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_battle battle_sessions;
  v_current uuid;
  v_count int;
  v_next int;
  v_expired jsonb;
  v_ticks jsonb := '[]'::jsonb;
begin
  select * into v_battle from battle_sessions where id = p_battle_id and status = 'active' for update;
  if v_battle.id is null then raise exception 'Combate não está ativo.'; end if;
  if v_battle.current_turn_index <> p_expected_index then
    return jsonb_build_object('index', v_battle.current_turn_index, 'round', v_battle.round_number, 'skipped', true);
  end if;
  v_current := public.combat_current_participant(p_battle_id);
  if not public.combat_controls(v_current) then raise exception 'Só o mestre ou o dono do turno pode encerrá-lo.'; end if;

  v_ticks := v_ticks || public.combat_condition_tick(p_battle_id, v_current, 'fim_turno');

  with expired as (
    delete from battle_effects
     where target_participant_id = v_current and remaining_turns = 1 and not skip_next_tick
     returning kind, attribute, element, label
  ) select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'attribute',attribute,'element',element,'label',label)), '[]'::jsonb)
      into v_expired from expired;
  update battle_effects set remaining_turns = remaining_turns - 1, updated_at = now()
   where target_participant_id = v_current and remaining_turns > 1 and not skip_next_tick;
  update battle_effects set skip_next_tick = false where target_participant_id = v_current and skip_next_tick;

  select count(*) into v_count from battle_participants where battle_session_id = p_battle_id;
  v_next := (v_battle.current_turn_index + 1) % greatest(1, v_count);
  update battle_sessions set current_turn_index = v_next,
         round_number = case when v_next = 0 then round_number + 1 else round_number end
   where id = p_battle_id;

  v_ticks := v_ticks || public.combat_condition_tick(p_battle_id, public.combat_current_participant(p_battle_id), 'inicio_turno');
  insert into battle_actions(id, battle_session_id, actor_participant_id, kind, round_number, result)
    values (gen_random_uuid(), p_battle_id, v_current, 'turn', v_battle.round_number,
            jsonb_build_object('ended', v_current, 'expired', v_expired, 'ticks', v_ticks));
  return jsonb_build_object('index', v_next, 'expired', v_expired, 'ticks', v_ticks);
end;
$$;
revoke all on function public.combat_next_turn(uuid,int) from public, anon;
grant execute on function public.combat_next_turn(uuid,int) to authenticated;

commit;
