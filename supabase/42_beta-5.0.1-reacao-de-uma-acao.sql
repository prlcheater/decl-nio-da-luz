-- Beta 5.0.1: cada reação vale UMA ação (ataque básico OU habilidade, sem Suprema) e termina sozinha.
-- A fila continua por ordem de clique. Aplicar depois do 41. Pode rodar mais de uma vez.
-- Se reaplicar qualquer patch de 15 a 39, rode o 39, o 40, o 41 e depois este.

begin;

do $$ begin
  if to_regprocedure('public.combat_weapon_conditions(uuid,uuid,uuid,boolean)') is null
     or not exists (select 1 from pg_proc where proname = 'combat_use_ability' and prosrc like '%then 0.45 else 0.09 end%') then
    raise exception 'Rode antes os patches 40 e 41.';
  end if;
end $$;

-- Reação em aberto que já gastou uma ação: encerra.
update public.battle_reactions set closed = true where not closed and (basic_used or ability_used);

create or replace function public.combat_act_gate(p_battle uuid, p_actor uuid, p_ability uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_battle battle_sessions;
  v_row battle_reactions;
  v_head uuid;
  v_suprema boolean := p_ability is not null and exists (select 1 from abilities where id = p_ability and type = 'suprema');
begin
  select * into v_battle from battle_sessions where id = p_battle;
  if coalesce((public.combat_participant_base(p_actor) ->> 'hp')::int, 0) <= 0 then raise exception 'Quem caiu não age.'; end if;
  if v_suprema and exists (select 1 from battle_participants where id = p_actor and character_id is not null)
     and exists (select 1 from battle_actions where battle_session_id = p_battle and actor_participant_id = p_actor
                  and round_number = v_battle.round_number and kind = 'ability' and result ->> 'tier' = 'suprema') then
    raise exception 'Só uma Suprema por rodada.';
  end if;
  if public.combat_current_participant(p_battle) is not distinct from p_actor then return; end if;

  -- 4.9: turno compartilhado. Quem reagiu divide o turno com o dono da vez; as ações seguem a fila.
  select * into v_row from battle_reactions
   where battle_session_id = p_battle and participant_id = p_actor
     and round_number = v_battle.round_number and turn_index = v_battle.current_turn_index and not closed
   order by seq desc limit 1 for update;
  if v_row.id is null then
    raise exception 'Não é o turno deste participante. Use Reagir para agir fora da vez.';
  end if;
  if v_suprema then raise exception 'Suprema não pode ser usada na reação.'; end if;
  v_head := public.combat_reaction_head(p_battle);
  if v_head is not null and v_head <> v_row.id then
    raise exception 'Aguarde: % reage primeiro.',
      (select p.name from battle_reactions r join battle_participants p on p.id = r.participant_id where r.id = v_head);
  end if;
  -- 5.0.1: uma ação por reação (básico OU habilidade). Usou, a reação termina e a fila anda.
  update battle_reactions set basic_used = true, ability_used = true, closed = true where id = v_row.id;
end;
$$;
revoke all on function public.combat_act_gate(uuid,uuid,uuid) from public, anon, authenticated;

commit;
