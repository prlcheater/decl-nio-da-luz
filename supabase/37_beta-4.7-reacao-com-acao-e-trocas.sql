-- Beta 4.7: ação na reação, invocações que somam, troca de turno fora da vez e correção das condições.
-- Aplicar depois do 36. Pode rodar mais de uma vez (não mexe no que o mestre editou).
--
-- 1. Condições que baixam atributo (lentidão, corrosão...) falhavam com
--    "battle_effects_amount_ok": o valor ia negativo. Agora vai positivo, como enfraquecimento.
-- 2. Cada reação libera 1 ataque básico e 1 habilidade (menos Suprema), até o turno passar.
-- 3. Invocações por uso: 2 no nível 1 e cresce com nível e qualidade. Somam até 6 por invocador.
-- 4. Troca de turno: qualquer um que ainda não jogou na rodada pode pedir.
--
-- Se reaplicar 23, 24, 25, 30 ou 36, rode 35, 36 e este de novo depois.

begin;

-- ---------- 1. reação com ação ----------
alter table public.battle_reactions add column if not exists turn_index int;
alter table public.battle_reactions add column if not exists basic_used boolean not null default false;
alter table public.battle_reactions add column if not exists ability_used boolean not null default false;
alter table public.battle_actions add column if not exists is_reaction boolean not null default false;

create or replace function public.combat_react(p_participant uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_battle battle_sessions;
  v_part battle_participants;
  v_used int;
  v_total int;
begin
  -- Trava o participante: dois cliques juntos não passam do limite.
  select * into v_part from battle_participants where id = p_participant for update;
  if v_part.id is null then raise exception 'Participante não está no combate.'; end if;
  select * into v_battle from battle_sessions where id = v_part.battle_session_id and status = 'active';
  if v_battle.id is null then raise exception 'Combate não está ativo.'; end if;
  if not public.combat_controls(p_participant) then raise exception 'Você não controla este personagem.'; end if;
  if coalesce((public.combat_participant_base(p_participant) ->> 'hp')::int, 1) <= 0 then
    raise exception 'Quem caiu não reage.';
  end if;
  if public.combat_has_flag(p_participant, 'blocksAction') then
    raise exception 'Incapacitado: não pode reagir até o efeito acabar.';
  end if;
  v_total := 1 + coalesce((select extra from battle_reaction_bonus
                            where participant_id = p_participant and until_round >= v_battle.round_number), 0);
  select count(*) into v_used from battle_reactions
   where battle_session_id = v_battle.id and participant_id = p_participant and round_number = v_battle.round_number;
  if v_used >= v_total then
    raise exception '%', case when v_total = 1 then 'Reação já usada nesta rodada.' else 'Todas as reações desta rodada já foram usadas.' end;
  end if;
  insert into battle_reactions(battle_session_id, participant_id, round_number, slot, turn_index)
    values (v_battle.id, p_participant, v_battle.round_number, v_used + 1, v_battle.current_turn_index);
  return jsonb_build_object('participant', p_participant, 'name', v_part.name, 'round', v_battle.round_number,
    'used', v_used + 1, 'total', v_total, 'turn', v_battle.current_turn_index);
end;
$$;
revoke all on function public.combat_react(uuid) from public, anon;
grant execute on function public.combat_react(uuid) to authenticated;

-- Pode agir? Na própria vez, sim. Fora dela, só gastando uma reação aberta neste turno.
create or replace function public.combat_act_gate(p_battle uuid, p_actor uuid, p_ability uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_battle battle_sessions;
  v_id uuid;
begin
  if public.combat_current_participant(p_battle) is not distinct from p_actor then return; end if;
  select * into v_battle from battle_sessions where id = p_battle;
  if not exists (select 1 from battle_reactions where battle_session_id = p_battle and participant_id = p_actor
                  and round_number = v_battle.round_number and turn_index = v_battle.current_turn_index) then
    raise exception 'Não é o turno deste participante. Use Reagir para agir fora da vez.';
  end if;
  if coalesce((public.combat_participant_base(p_actor) ->> 'hp')::int, 0) <= 0 then raise exception 'Quem caiu não reage.'; end if;
  if p_ability is not null and exists (select 1 from abilities where id = p_ability and type = 'suprema') then
    raise exception 'Suprema não pode ser usada na reação.';
  end if;
  select id into v_id from battle_reactions
   where battle_session_id = p_battle and participant_id = p_actor
     and round_number = v_battle.round_number and turn_index = v_battle.current_turn_index
     and case when p_ability is null then not basic_used else not ability_used end
   order by slot limit 1 for update;
  if v_id is null then
    raise exception '%', case when p_ability is null then 'O ataque básico desta reação já foi usado.' else 'A habilidade desta reação já foi usada.' end;
  end if;
  update battle_reactions set basic_used = basic_used or p_ability is null, ability_used = ability_used or p_ability is not null
   where id = v_id;
end;
$$;
revoke all on function public.combat_act_gate(uuid,uuid,uuid) from public, anon, authenticated;

create or replace function public.combat_action_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'ability' then
    -- 4.7: agiu fora da própria vez = ação de reação (já conferida em combat_act_gate).
    new.is_reaction := exists (select 1 from battle_participants p where p.id = new.actor_participant_id and p.summoner_participant_id is null)
      and public.combat_current_participant(new.battle_session_id) is distinct from new.actor_participant_id;
    -- 3.5: no turno provisório das invocações, só elas agem.
    if not new.is_reaction and exists (select 1 from battle_sessions s where s.id = new.battle_session_id and s.summon_phase is not null)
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
    if not new.is_reaction and (select count(*) from battle_actions
         where battle_session_id = new.battle_session_id and actor_participant_id = new.actor_participant_id
           and round_number = new.round_number and kind = 'ability' and not is_reaction) >= 5 then
      raise exception 'Limite de 5 ações por turno. Aguarde o mestre passar o turno.';
    end if;
  end if;
  return new;
end;
$$;

-- ---------- 2. invocações ----------
-- Quantidade = 2 + parte inteira de (nível - 1) / passo. Passo: Comum 4, Especial 3, Suprema 2.
-- Comum 2 a 4, Especial 2 a 5, Suprema 2 a 6. Espelha summonCount no site.
create or replace function public.combat_summon_count(p_tier text, p_level int)
returns int language sql immutable as $$
  select 2 + (greatest(1, least(10, coalesce(p_level, 1))) - 1) / (case p_tier when 'suprema' then 2 when 'especial' then 3 else 4 end)
$$;

create or replace function public.combat_summon(p_battle uuid, p_actor uuid, p_ability uuid, p_tier text,
  p_name text, p_level int, p_turns int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor jsonb;
  v_actor_row battle_participants;
  v_tier text := case when p_tier in ('especial','suprema') then p_tier else 'comum' end;
  v_qty int;
  v_hp int;
  v_tok battle_tokens;
  v_id uuid;
  v_name text;
  v_ids uuid[] := '{}';
  i int;
  v_have int;
  v_gone int := 0;
  v_label text;
  v_num int;
begin
  v_actor := public.combat_participant_base(p_actor);
  select * into v_actor_row from battle_participants where id = p_actor;
  v_qty := public.combat_summon_count(v_tier, p_level);
  v_hp := greatest(1, round((v_actor->>'hp_max')::numeric * public.combat_summon_pct(v_tier)));
  v_name := coalesce(nullif(trim(p_name), ''), 'Invocação');

  -- 4.7: as invocações somam até 6 por invocador; passou disso, saem as mais antigas.
  v_qty := least(v_qty, 6);
  select count(*) into v_have from battle_participants where summoner_participant_id = p_actor;
  if v_have + v_qty > 6 then
    v_gone := v_have + v_qty - 6;
    delete from battle_participants where id in (
      select id from battle_participants where summoner_participant_id = p_actor
       order by created_at, name collate "C", id limit v_gone);
    v_have := v_have - v_gone;
  end if;

  select * into v_tok from battle_tokens where participant_id = p_actor;
  for i in v_have + 1 .. v_have + v_qty loop
    -- Primeiro número livre, para não repetir nome em campo.
    v_num := 1;
    loop
      v_label := v_name || ' ' || v_num;
      exit when not exists (select 1 from battle_participants where summoner_participant_id = p_actor and name = v_label);
      v_num := v_num + 1;
    end loop;
    insert into battle_participants(battle_session_id, name, side, initiative_roll, initiative_bonus, initiative_total,
        summoner_participant_id, summon_ability_id, summon_tier, summon_hp, summon_hp_max, summon_turns, created_at)
      values (p_battle, v_label, v_actor_row.side,
        0, 0, v_actor_row.initiative_total, p_actor, p_ability, v_tier, v_hp, v_hp, p_turns, clock_timestamp())
      returning id into v_id;
    v_ids := v_ids || v_id;
    if v_tok.id is not null then
      insert into battle_tokens(battle_session_id, map_id, participant_id, label, x, y, color, size, z)
        values (p_battle, v_tok.map_id, v_id, v_label,
          least(1, greatest(0, v_tok.x + v_tok.size * 0.9 * (case when i % 2 = 1 then 1 else -1 end) * ((i + 1) / 2))),
          least(1, greatest(0, v_tok.y + v_tok.size * 0.6)),
          null, greatest(0.01, v_tok.size * 0.75), v_tok.z);
    end if;
  end loop;

  return jsonb_build_object('kind','invocacao','target',p_actor,'target_name',v_actor->>'name',
    'summon_name',v_name,'summon_tier',v_tier,'quantity',v_qty,'hp_max',v_hp,'duration',p_turns,'replaced',v_gone,'summons',to_jsonb(v_ids));
end;
$$;
revoke all on function public.combat_summon(uuid,uuid,uuid,text,text,int,int) from public, anon, authenticated;

-- ---------- 3. trechos trocados nas funções de ação ----------
-- Só estes trechos mudam; o resto de cada função fica como está instalado.
do $$
declare
  r record; v_oid oid; v_n int; v_def text;
begin
  for r in select * from (values
    (1, 'combat_use_ability', $a$if public.combat_current_participant(v_battle.id) is distinct from p_actor_participant_id then raise exception 'Não é o turno deste participante.'; end if;$a$, $b$perform public.combat_act_gate(v_battle.id, p_actor_participant_id, p_ability_id);$b$),
    (2, 'combat_basic_attack', $a$if public.combat_current_participant(v_battle.id) is distinct from p_actor_participant_id then raise exception 'Não é o turno deste participante.'; end if;$a$, $b$perform public.combat_act_gate(v_battle.id, p_actor_participant_id, null);$b$),
    (3, 'combat_use_ability', $a$v_condrow.attribute, coalesce(v_condrow.amount, 0), v_condrow.turns$a$, $b$v_condrow.attribute, greatest(1, abs(coalesce(v_condrow.amount, 0))), v_condrow.turns$b$)
  ) t(ord, fn, de, para) order by ord loop
    select count(*), min(p.oid::text)::oid into v_n, v_oid
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = r.fn;
    if v_n <> 1 then raise exception 'Patch 37: esperava uma função %, achei %. Nada foi alterado.', r.fn, v_n; end if;
    v_def := pg_get_functiondef(v_oid);
    continue when position(r.para in v_def) > 0;
    if length(v_def) - length(replace(v_def, r.de, '')) <> length(r.de) then
      raise exception 'Patch 37: não reconheci um trecho de %. Nada foi alterado.', r.fn;
    end if;
    execute replace(v_def, r.de, r.para);
  end loop;
end $$;

-- ---------- 4. troca de turno ----------
-- Vazio = pode trocar; senão, o motivo.
create or replace function public.combat_swap_block(p_battle uuid, p_participant uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  v_battle battle_sessions;
  v_part battle_participants;
  v_count int;
  v_cur int;
  v_idx int;
begin
  select * into v_battle from battle_sessions where id = p_battle;
  select * into v_part from battle_participants where id = p_participant and battle_session_id = p_battle;
  if v_part.id is null or v_part.character_id is null or v_part.summoner_participant_id is not null then
    return 'Só dá para trocar entre elementalistas.';
  end if;
  if coalesce((public.combat_participant_base(p_participant) ->> 'hp')::int, 0) <= 0 then return v_part.name || ' está fora de combate.'; end if;
  select count(*) into v_count from battle_participants where battle_session_id = p_battle and summoner_participant_id is null;
  v_cur := v_battle.current_turn_index % greatest(1, v_count);
  v_idx := public.combat_order_index(p_battle, p_participant);
  if v_idx < v_cur or (v_idx = v_cur and v_battle.summon_phase is not null) then return v_part.name || ' já jogou nesta rodada.'; end if;
  if exists (select 1 from battle_actions where battle_session_id = p_battle and actor_participant_id = p_participant
              and round_number = v_battle.round_number and kind = 'ability' and not is_reaction) then
    return v_part.name || ' já agiu nesta rodada.';
  end if;
  if exists (select 1 from battle_turn_swaps where battle_session_id = p_battle and round_number = v_battle.round_number
              and status = 'accepted' and p_participant in (from_participant_id, to_participant_id)) then
    return v_part.name || ' já trocou de turno nesta rodada.';
  end if;
  return null;
end;
$$;
revoke all on function public.combat_swap_block(uuid,uuid) from public, anon, authenticated;

drop function if exists public.combat_swap_request(uuid, uuid);
create or replace function public.combat_swap_request(p_battle_id uuid, p_target uuid, p_from uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_battle battle_sessions;
  v_from uuid;
  v_block text;
  v_id uuid;
begin
  select * into v_battle from battle_sessions where id = p_battle_id and status = 'active' for update;
  if v_battle.id is null then raise exception 'Combate não está ativo.'; end if;
  v_from := coalesce(p_from, public.combat_current_participant(p_battle_id));
  if v_from is null or not public.combat_controls(v_from) then raise exception 'Você não controla este personagem.'; end if;
  if v_from = p_target then raise exception 'Escolha outro aliado.'; end if;
  v_block := coalesce(public.combat_swap_block(p_battle_id, v_from), public.combat_swap_block(p_battle_id, p_target));
  if v_block is not null then raise exception '%', v_block; end if;
  if (select count(distinct side) from battle_participants where id in (v_from, p_target)) <> 1 then
    raise exception 'Só dá para trocar com um aliado.';
  end if;

  -- O pedido novo substitui os abertos que envolvem um dos dois.
  update battle_turn_swaps set status = 'cancelled', resolved_at = now()
   where battle_session_id = p_battle_id and status = 'pending'
     and (from_participant_id in (v_from, p_target) or to_participant_id in (v_from, p_target));
  insert into battle_turn_swaps (battle_session_id, round_number, from_participant_id, to_participant_id)
    values (p_battle_id, v_battle.round_number, v_from, p_target) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.combat_swap_request(uuid, uuid, uuid) from public, anon;
grant execute on function public.combat_swap_request(uuid, uuid, uuid) to authenticated;

create or replace function public.combat_swap_answer(p_swap_id uuid, p_accept boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_swap battle_turn_swaps;
  v_battle battle_sessions;
  v_ids uuid[];
  v_totals int[];
  v_a int;
  v_b int;
  v_total int;
  v_prev int;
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
     or public.combat_swap_block(v_battle.id, v_swap.from_participant_id) is not null
     or public.combat_swap_block(v_battle.id, v_swap.to_participant_id) is not null then
    update battle_turn_swaps set status = 'cancelled', resolved_at = now() where id = p_swap_id;
    return jsonb_build_object('status', 'expired');
  end if;

  -- Os dois trocam de lugar na fila; os outros ficam onde estão. Em empate de
  -- iniciativa, sobe 1 ponto para a ordem não depender do nome.
  select array_agg(id order by initiative_total desc, name collate "C", id),
         array_agg(initiative_total order by initiative_total desc, name collate "C", id)
    into v_ids, v_totals
    from battle_participants where battle_session_id = v_battle.id and summoner_participant_id is null;
  v_a := array_position(v_ids, v_swap.from_participant_id);
  v_b := array_position(v_ids, v_swap.to_participant_id);
  v_ids[v_a] := v_swap.to_participant_id;
  v_ids[v_b] := v_swap.from_participant_id;
  for i in reverse array_length(v_ids, 1) .. 1 loop
    v_total := v_totals[i];
    if v_prev is not null and v_total <= v_prev then v_total := v_prev + 1; end if;
    update battle_participants set initiative_total = v_total where id = v_ids[i] and initiative_total <> v_total;
    v_prev := v_total;
  end loop;
  update battle_turn_swaps set status = 'accepted', resolved_at = now() where id = p_swap_id;
  return jsonb_build_object('status', 'accepted');
end;
$$;
revoke all on function public.combat_swap_answer(uuid, boolean) from public, anon;
grant execute on function public.combat_swap_answer(uuid, boolean) to authenticated;

commit;
