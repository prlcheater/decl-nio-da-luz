-- ============================================================
-- BETA 2.8 - Invocações
-- ============================================================
-- Aplicar depois do 22. Pode rodar mais de uma vez.
--
-- 1. Novo efeito de habilidade 'invocacao' (alvo: o próprio usuário).
--    A quantidade vem do nível da habilidade e da qualidade (combat_summon_count):
--    Comum 1 (+1 a cada 5 níveis), Especial 2 (+1 a cada 4), Suprema 3 (+1 a cada 3).
--    duration = turnos do invocador. Nome em definition.summonName.
-- 2. A invocação é um participante do combate (battle_participants) com
--    summoner_participant_id preenchido. Fica FORA da fila de iniciativa:
--    age no turno de quem invocou. Pode ser alvo de dano, cura e efeitos.
-- 3. Força derivada do invocador e do nível da habilidade:
--    PV = 20% / 35% / 50% do PV máximo do invocador (Comum/Especial/Suprema);
--    atributos = a mesma % dos do invocador; ataque padrão = ataque básico do
--    invocador x 0,6 / 1,0 / 1,5. Um ataque por invocação por turno do invocador.
-- 4. Some quando a duração acaba, quando chega a 0 PV ou quando o invocador cai.
--    Usar a mesma habilidade de novo substitui as invocações anteriores dela.
-- 5. Token no VTT criado ao lado do invocador; o dono move no turno do invocador.

begin;

-- ---------- colunas ----------
alter table public.battle_participants add column if not exists summoner_participant_id uuid references public.battle_participants(id) on delete cascade;
alter table public.battle_participants add column if not exists summon_ability_id uuid references public.abilities(id) on delete set null;
alter table public.battle_participants add column if not exists summon_tier text;
alter table public.battle_participants add column if not exists summon_hp int;
alter table public.battle_participants add column if not exists summon_hp_max int;
alter table public.battle_participants add column if not exists summon_turns int;

alter table public.battle_participants drop constraint if exists battle_participants_one_owner;
alter table public.battle_participants add constraint battle_participants_one_owner check (
  (summoner_participant_id is null and (character_id is not null) <> (enemy_instance_id is not null))
  or (summoner_participant_id is not null and character_id is null and enemy_instance_id is null
      and summon_tier in ('comum','especial','suprema') and summon_hp is not null and summon_hp_max > 0 and summon_turns > 0));

create index if not exists battle_participants_summoner_idx on public.battle_participants(summoner_participant_id) where summoner_participant_id is not null;

-- ---------- definição: aceita o efeito 'invocacao' ----------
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
    if k is null or not (k = any(array['dano','cura','escudo','buff','debuff','controle','purificacao','preparacao','movimento','invocacao']))
      or e->>'scaler' is null or not (e->>'scaler' = any(attrs)) then return false; end if;
    if e->'element' <> 'null'::jsonb and not (e->>'element' = any(array['Élix','Gaia','Galeo','Glácis','Granite','Ignis','Marine','Umbra','Aura'])) then return false; end if;
    if jsonb_typeof(e->'appliesElement') <> 'boolean' then return false; end if;
    if (e->>'appliesElement')::boolean and e->'element' = 'null'::jsonb then return false; end if;
    if k in ('dano','debuff','controle') then
      if e->>'target' is distinct from 'enemy' then return false; end if;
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
      if (e->>'duration')::numeric <> trunc((e->>'duration')::numeric) or (e->>'duration')::numeric not between 1 and 20 then return false; end if;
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
    if e->>'kind' not in ('dano','cura','escudo','buff','debuff','invocacao') then return false; end if;
  end loop;
  return true;
exception when others then return false;
end;
$$;

-- ---------- força da invocação por nível ----------
create or replace function public.combat_summon_pct(p_tier text)
returns numeric language sql immutable as $$
  select case p_tier when 'suprema' then 0.5 when 'especial' then 0.35 else 0.2 end
$$;

-- ---------- ficha base: ramo da invocação ----------
create or replace function public.combat_participant_base(p_participant uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select case
  when p.summoner_participant_id is not null then (
    select jsonb_build_object('kind','summon','ref',p.id,'summoner',p.summoner_participant_id,'user_id',b->'user_id',
      'name',p.name,'side',p.side,'level',b->'level',
      'attack',round((b->>'attack')::numeric * public.combat_summon_pct(p.summon_tier)),
      'resistance',round((b->>'resistance')::numeric * public.combat_summon_pct(p.summon_tier)),
      'agility',round((b->>'agility')::numeric * public.combat_summon_pct(p.summon_tier)),
      'intellect',round((b->>'intellect')::numeric * public.combat_summon_pct(p.summon_tier)),
      'charisma',round((b->>'charisma')::numeric * public.combat_summon_pct(p.summon_tier)),
      'hp',p.summon_hp,'ep',0,'tier',p.summon_tier,'hp_max',p.summon_hp_max,'ep_max',0)
    from (select public.combat_participant_base(p.summoner_participant_id) as b) s)
  when p.character_id is not null then (
    select jsonb_build_object('kind','character','ref',c.id,'user_id',c.user_id,'name',p.name,'side',p.side,
      'level',c.level,'attack',c.attack,'resistance',c.resistance,'agility',c.agility,'intellect',c.intellect,'charisma',c.charisma,
      'hp',c.hp_current,'ep',c.ep_current,'tier',null,
      'hp_max',500 + c.resistance*150 + c.level*10,'ep_max',300 + c.intellect*100 + c.level*8)
    from characters c where c.id = p.character_id)
  else (
    select jsonb_build_object('kind','enemy','ref',i.id,'enemy_id',e.id,'user_id',null,'name',p.name,'side',p.side,
      'level',e.level,'attack',e.attack,'resistance',e.resistance,'agility',e.agility,'intellect',e.intellect,'charisma',e.charisma,
      'hp',i.hp_current,'ep',i.ep_current,'tier',e.tier,
      'hp_max',round((500 + e.resistance*150 + e.level*10) * (case e.tier when 'elite' then 1.5 when 'boss' then 3.0 else 1.0 end)),
      'ep_max',round((300 + e.intellect*100 + e.level*8) * (case e.tier when 'elite' then 1.5 when 'boss' then 3.0 else 1.0 end)))
    from enemy_instances i join enemies e on e.id = i.enemy_id where i.id = p.enemy_instance_id)
  end
  from battle_participants p where p.id = p_participant;
$$;

-- ---------- ordem de turno: invocações ficam fora ----------
create or replace function public.combat_current_participant(p_battle uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select p.id from battle_participants p, battle_sessions s
   where s.id = p_battle and p.battle_session_id = s.id and p.summoner_participant_id is null
   order by p.initiative_total desc, p.name collate "C", p.id
   offset (select s2.current_turn_index % greatest(1, (select count(*) from battle_participants
                                                        where battle_session_id = p_battle and summoner_participant_id is null))
             from battle_sessions s2 where s2.id = p_battle)
   limit 1;
$$;

-- Quem controla o invocador controla a invocação.
create or replace function public.combat_controls(p_participant uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(is_mestre(), false) or exists (
    select 1 from battle_participants p
      join battle_participants o on o.id = coalesce(p.summoner_participant_id, p.id)
      join characters c on c.id = o.character_id
     where p.id = p_participant and c.user_id = auth.uid());
$$;

-- ---------- dano: ramo da invocação ----------
create or replace function public.combat_apply_damage(p_recipient uuid, p_raw int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rec jsonb; v_res int; v_mit int; v_after int; v_absorbed int; v_loss int;
  v_barrier battle_effects;
begin
  v_rec := public.combat_participant_base(p_recipient);
  v_res := public.combat_effective_attr(p_recipient, 'resistance');
  v_mit := public.combat_roll_sum(public.combat_pool_size(v_res), 10) + v_res;
  v_after := greatest(0, p_raw - v_mit);
  select * into v_barrier from battle_effects where target_participant_id = p_recipient and kind = 'barreira' for update;
  v_absorbed := least(coalesce(v_barrier.amount, 0), v_after);
  if v_absorbed > 0 then
    if v_barrier.amount - v_absorbed > 0 then
      update battle_effects set amount = amount - v_absorbed, updated_at = now() where id = v_barrier.id;
    else
      delete from battle_effects where id = v_barrier.id;
    end if;
  end if;
  v_loss := v_after - v_absorbed;
  if v_rec->>'kind' = 'character' then
    update characters set hp_current = greatest(0, hp_current - v_loss) where id = (v_rec->>'ref')::uuid;
  elsif v_rec->>'kind' = 'summon' then
    update battle_participants set summon_hp = greatest(0, summon_hp - v_loss) where id = p_recipient;
  else
    update enemy_instances set hp_current = greatest(0, hp_current - v_loss) where id = (v_rec->>'ref')::uuid;
  end if;
  return jsonb_build_object('kind','dano','target',p_recipient,'target_name',v_rec->>'name','raw',p_raw,
    'mitigation',v_mit,'absorbed',v_absorbed,'hp_loss',v_loss,
    'hp_after',greatest(0,(v_rec->>'hp')::int - v_loss),'hp_max',(v_rec->>'hp_max')::int);
end;
$$;

-- ---------- limpeza: invocações a 0 PV ou com o invocador caído ----------
create or replace function public.combat_cleanup_summons(p_battle uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from battle_participants p
   where p.battle_session_id = p_battle and p.summoner_participant_id is not null
     and (p.summon_hp <= 0
          or coalesce((public.combat_participant_base(p.summoner_participant_id)->>'hp')::int, 0) <= 0);
end;
$$;

-- ---------- criar invocações (chamada por combat_use_ability) ----------
-- Quantidade de unidades: qualidade + nível da habilidade (1 a 10).
create or replace function public.combat_summon_count(p_tier text, p_level int)
returns int language sql immutable as $$
  select case p_tier
    when 'suprema' then 3 + (greatest(1, least(10, coalesce(p_level, 1))) - 1) / 3
    when 'especial' then 2 + (greatest(1, least(10, coalesce(p_level, 1))) - 1) / 4
    else 1 + (greatest(1, least(10, coalesce(p_level, 1))) - 1) / 5 end
$$;

drop function if exists public.combat_summon(uuid,uuid,uuid,text,text,int,int);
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
begin
  v_actor := public.combat_participant_base(p_actor);
  select * into v_actor_row from battle_participants where id = p_actor;
  v_qty := public.combat_summon_count(v_tier, p_level);
  v_hp := greatest(1, round((v_actor->>'hp_max')::numeric * public.combat_summon_pct(v_tier)));
  v_name := coalesce(nullif(trim(p_name), ''), 'Invocação');

  -- Usar de novo substitui as invocações anteriores desta habilidade.
  delete from battle_participants where summoner_participant_id = p_actor and summon_ability_id = p_ability;

  select * into v_tok from battle_tokens where participant_id = p_actor;
  for i in 1 .. v_qty loop
    insert into battle_participants(battle_session_id, name, side, initiative_roll, initiative_bonus, initiative_total,
        summoner_participant_id, summon_ability_id, summon_tier, summon_hp, summon_hp_max, summon_turns)
      values (p_battle, case when v_qty > 1 then v_name || ' ' || i else v_name end, v_actor_row.side,
        0, 0, v_actor_row.initiative_total, p_actor, p_ability, v_tier, v_hp, v_hp, p_turns)
      returning id into v_id;
    v_ids := v_ids || v_id;
    if v_tok.id is not null then
      insert into battle_tokens(battle_session_id, map_id, participant_id, label, x, y, color, size, z)
        values (p_battle, v_tok.map_id, v_id, case when v_qty > 1 then v_name || ' ' || i else v_name end,
          least(1, greatest(0, v_tok.x + v_tok.size * 0.9 * (case when i % 2 = 1 then 1 else -1 end) * ((i + 1) / 2))),
          least(1, greatest(0, v_tok.y + v_tok.size * 0.6)),
          null, greatest(0.01, v_tok.size * 0.75), v_tok.z);
    end if;
  end loop;

  return jsonb_build_object('kind','invocacao','target',p_actor,'target_name',v_actor->>'name',
    'summon_name',v_name,'summon_tier',v_tier,'quantity',v_qty,'hp_max',v_hp,'duration',p_turns,'summons',to_jsonb(v_ids));
end;
$$;
revoke all on function public.combat_summon(uuid,uuid,uuid,text,text,int,int) from public, anon, authenticated;
revoke all on function public.combat_cleanup_summons(uuid) from public, anon, authenticated;

-- ---------- ataque padrão da invocação ----------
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
  if public.combat_current_participant(v_battle.id) is distinct from v_summon.summoner_participant_id then
    raise exception 'A invocação só age no turno de quem a invocou.';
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

-- ---------- passar o turno: conta só quem tem iniciativa; vence as invocações ----------
create or replace function public.combat_next_turn(p_battle_id uuid, p_expected_index int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_battle battle_sessions;
  v_current uuid;
  v_count int;
  v_next int;
  v_expired jsonb;
  v_ticks jsonb := '[]'::jsonb;
  v_gone jsonb;
begin
  select * into v_battle from battle_sessions where id = p_battle_id and status = 'active' for update;
  if v_battle.id is null then raise exception 'Combate não está ativo.'; end if;
  if v_battle.current_turn_index <> p_expected_index then
    return jsonb_build_object('index', v_battle.current_turn_index, 'round', v_battle.round_number, 'skipped', true);
  end if;
  v_current := public.combat_current_participant(p_battle_id);
  if not public.is_mestre() then raise exception 'Só o mestre passa o turno.'; end if;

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

  -- 2.8: invocações contam a duração nos turnos de quem invocou.
  with gone as (
    delete from battle_participants where summoner_participant_id = v_current and summon_turns <= 1 returning name
  ) select coalesce(jsonb_agg(name), '[]'::jsonb) into v_gone from gone;
  update battle_participants set summon_turns = summon_turns - 1 where summoner_participant_id = v_current;
  perform public.combat_cleanup_summons(p_battle_id);

  select count(*) into v_count from battle_participants where battle_session_id = p_battle_id and summoner_participant_id is null;
  v_next := (v_battle.current_turn_index + 1) % greatest(1, v_count);
  update battle_sessions set current_turn_index = v_next,
         round_number = case when v_next = 0 then round_number + 1 else round_number end
   where id = p_battle_id;

  v_ticks := v_ticks || public.combat_condition_tick(p_battle_id, public.combat_current_participant(p_battle_id), 'inicio_turno');
  insert into battle_actions(id, battle_session_id, actor_participant_id, kind, round_number, result)
    values (gen_random_uuid(), p_battle_id, v_current, 'turn', v_battle.round_number,
            jsonb_build_object('ended', v_current, 'expired', v_expired, 'ticks', v_ticks, 'summons_gone', v_gone));
  return jsonb_build_object('index', v_next, 'expired', v_expired, 'ticks', v_ticks, 'summons_gone', v_gone);
end;
$$;
revoke all on function public.combat_next_turn(uuid,int) from public, anon;
grant execute on function public.combat_next_turn(uuid,int) to authenticated;

-- ---------- habilidade: efeito invocacao + cura em invocação (sobre a versão do 22) ----------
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
  v_has_hostile := exists (select 1 from jsonb_array_elements(v_effects) x where x->>'kind' in ('dano','debuff'));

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
  v_cd := case v_tier when 'especial' then 1 when 'suprema' then 3 else 0 end;
  v_dc := case v_tier when 'especial' then 15 when 'suprema' then 20 else 10 end;
  select last_used_round into v_last_round from battle_ability_cooldowns where participant_id = p_actor_participant_id and ability_id = p_ability_id;
  if v_last_round is not null and v_battle.round_number - v_last_round < v_cd then raise exception 'Habilidade em recarga.'; end if;
  v_cost := round(v_pct * (v_actor->>'ep_max')::numeric);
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

      if e->>'kind' in ('dano','cura','escudo') then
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
          values (v_battle.id, v_recipient, p_actor_participant_id, p_ability_id, 'debuff', 'agility', 3, 1, 'Congelado')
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
    v_pct := case v_tier when 'suprema' then 0.02 when 'sintetica' then 0.01 when 'especial' then 0.01 else 0 end;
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

-- ---------- ataque básico: limpa invocações caídas (sobre a versão do 20) ----------
create or replace function public.combat_basic_attack(p_action_id uuid, p_actor_participant_id uuid,
  p_target_participant_id uuid, p_estourar text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  v_battle battle_sessions;
  v_existing battle_actions;
  v_actor jsonb;
  v_target jsonb;
  v_scaler int;
  v_raw int;
  v_out jsonb;
  v_result jsonb;
begin
  if p_action_id is null then raise exception 'Ação sem identificador.'; end if;

  select b.* into v_battle from battle_sessions b
    join battle_participants bp on bp.battle_session_id = b.id
   where bp.id = p_actor_participant_id and b.status = 'active'
   for update of b;
  if v_battle.id is null then raise exception 'Combate não está ativo.'; end if;

  select * into v_existing from battle_actions where id = p_action_id;
  if found then
    if v_existing.actor_participant_id is distinct from p_actor_participant_id then raise exception 'Identificador de ação já usado.'; end if;
    return v_existing.result;
  end if;

  if not public.combat_controls(p_actor_participant_id) then raise exception 'Você não controla este participante.'; end if;
  if public.combat_current_participant(v_battle.id) is distinct from p_actor_participant_id then raise exception 'Não é o turno deste participante.'; end if;
  if not exists (select 1 from battle_participants where id = p_target_participant_id and battle_session_id = v_battle.id) then
    raise exception 'Alvo não está neste combate.';
  end if;
  if exists (select 1 from battle_actions
              where battle_session_id = v_battle.id and actor_participant_id = p_actor_participant_id
                and round_number = v_battle.round_number and kind = 'ability'
                and coalesce((result ->> 'basico')::boolean, false)) then
    raise exception 'Ataque básico já usado neste turno.';
  end if;

  v_actor := public.combat_participant_base(p_actor_participant_id);
  v_target := public.combat_participant_base(p_target_participant_id);
  if v_actor ->> 'side' = v_target ->> 'side' then raise exception 'Sem fogo amigo: escolha um adversário.'; end if;

  -- 2.5: 60% de uma habilidade Comum de nível 1 já com a potência x3 (3 + (Ataque × 10)d2) × 1,8,
  -- com o multiplicador do tier para inimigos. De graça, mas abaixo de gastar energia.
  v_scaler := public.combat_effective_attr(p_actor_participant_id, 'attack');
  v_raw := round((3 + public.combat_roll_sum(least(200, greatest(1, v_scaler) * 10), 2)) * 1.8
    * (case when v_actor ->> 'kind' = 'enemy' then (case v_actor ->> 'tier' when 'elite' then 0.9 when 'boss' then 1.1 else 0.7 end) else 1 end));
  v_out := jsonb_build_array(public.combat_apply_damage(p_target_participant_id, v_raw));

  if coalesce(p_estourar, '') <> '' then
    v_out := v_out || public.combat_particles_burst(v_battle.id, p_actor_participant_id, p_target_participant_id,
      p_estourar, 'comum', coalesce((v_target ->> 'hp_max')::int, 0));
  end if;

  perform public.combat_cleanup_summons(v_battle.id);

  v_result := jsonb_build_object('action_id', p_action_id, 'actor', p_actor_participant_id,
    'actor_name', v_actor ->> 'name', 'ability_name', 'Ataque básico', 'tier', 'comum', 'cost', 0,
    'basico', true, 'critico', false, 'ponto_vital', false, 'execution', null, 'effects', v_out);
  insert into battle_actions(id, battle_session_id, actor_participant_id, ability_id, kind, round_number, result)
    values (p_action_id, v_battle.id, p_actor_participant_id, null, 'ability', v_battle.round_number, v_result);
  return v_result;
end;
$fn$;

revoke all on function public.combat_basic_attack(uuid,uuid,uuid,text) from public, anon;
grant execute on function public.combat_basic_attack(uuid,uuid,uuid,text) to authenticated;

commit;
