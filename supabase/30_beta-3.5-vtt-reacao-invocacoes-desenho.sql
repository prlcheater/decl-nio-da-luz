-- ============================================================
-- BETA 3.5 - VTT: reação, invocações com turno, mais ações por turno
-- ============================================================
-- Aplicar depois do 29. Pode rodar mais de uma vez.
--
-- 1. Reação: cada participante pode reagir UMA vez por rodada (battle_reactions).
--    combat_react() grava e o Realtime avisa a mesa inteira.
-- 2. Invocações: ganham um turno provisório logo depois do dono. O primeiro
--    "Próximo turno" abre a vez delas (battle_sessions.summon_phase); só elas agem
--    (o ataque da invocação, uma vez cada); o segundo segue a fila.
-- 3. Repetir habilidade/ataque básico e até 5 ações por turno.
-- (A caneta do VTT é só broadcast: não usa tabela.)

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
  if public.combat_has_flag(p_participant, 'blocksAction') then
    raise exception 'Incapacitado: não pode reagir até o efeito acabar.';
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

-- 3.5: quem fica imóvel (imobilização, enraizado) também perde ação e reação, como congelado/petrificado/espasmo.
update public.combat_conditions set flags = flags || '{"blocksAction":true,"blocksMove":true}'::jsonb
 where id in ('imobilizacao', 'enraizado');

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
           and round_number = new.round_number and kind = 'ability') >= 5 then
      raise exception 'Limite de 5 ações por turno. Aguarde o mestre passar o turno.';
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

-- Realtime: a reação chega na hora para a mesa.
do $$
declare t text;
begin
  foreach t in array array['battle_reactions'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- 3.5: reações elementais novas e reações de Lexus ----------
create or replace function public.combat_reaction(a text, b text)
returns text language sql immutable as $$
  select case
    when (a, b) in (('Marine','Ignis'), ('Ignis','Marine')) then 'vaporizacao'
    when (a, b) in (('Ignis','Glácis'), ('Glácis','Ignis')) then 'derretimento'
    when (a, b) in (('Marine','Glácis'), ('Glácis','Marine')) then 'congelamento'
    when (a, b) in (('Marine','Élix'), ('Élix','Marine')) then 'conducao'
    when (a, b) in (('Ignis','Galeo'), ('Galeo','Ignis')) then 'alastramento'
    when (a, b) in (('Marine','Gaia'), ('Gaia','Marine')) then 'germinacao'
    when (a, b) in (('Élix','Glácis'), ('Glácis','Élix')) then 'superconducao'
    when (a, b) in (('Élix','Ignis'), ('Ignis','Élix')) then 'sobrecarga'
    when (a, b) in (('Élix','Galeo'), ('Galeo','Élix')) then 'tormenta'
    when (a, b) in (('Galeo','Glácis'), ('Glácis','Galeo')) then 'nevasca'
    when (a, b) in (('Galeo','Marine'), ('Marine','Galeo')) then 'tufao'
    when (a, b) in (('Granite','Marine'), ('Marine','Granite')) then 'lamacal'
    when (a, b) in (('Granite','Ignis'), ('Ignis','Granite')) then 'magma'
    when (a, b) in (('Gaia','Ignis'), ('Ignis','Gaia')) then 'incendio'
    -- Lexus reage com todos os elementos e fortalece a equipe de quem disparou.
    when a = 'Lexus' and b <> 'Lexus' then 'luz_' || lower(translate(b, 'ÉáÁ', 'Eaa'))
    when b = 'Lexus' and a <> 'Lexus' then 'luz_' || lower(translate(a, 'ÉáÁ', 'Eaa'))
  end
$$;

create or replace function public.combat_reaction_fits(p_reaction text, p_kind text)
returns boolean language sql immutable as $$
  select case
    when p_reaction like 'luz_%' then true
    when p_reaction = 'germinacao' then p_kind = 'cura'
    when p_reaction in ('congelamento','superconducao','nevasca') then p_kind in ('dano','debuff')
    else p_kind = 'dano'
  end
$$;

-- Consequências das reações novas (as antigas seguem dentro de combat_use_ability).
create or replace function public.combat_reaction_extra(p_battle uuid, p_actor uuid, p_ability uuid,
  p_recipient uuid, p_reaction text, p_raw int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_out jsonb := '[]'::jsonb;
  v_side text;
  v_actor_side text;
  v_sec record;
  v_buffs jsonb;
  b jsonb;
begin
  select side into v_side from battle_participants where id = p_recipient;
  select side into v_actor_side from battle_participants where id = p_actor;

  if p_reaction in ('superconducao', 'nevasca') then
    insert into battle_effects(battle_session_id, target_participant_id, source_participant_id, ability_id, kind, attribute, amount, remaining_turns, label)
      values (p_battle, p_recipient, p_actor, p_ability, 'debuff',
              case p_reaction when 'nevasca' then 'agility' else 'resistance' end,
              case p_reaction when 'nevasca' then 5 else 3 end, 2,
              case p_reaction when 'nevasca' then 'Nevasca' else 'Supercondução' end)
      on conflict (target_participant_id, kind, attribute, (coalesce(element, '')), (coalesce(condition_id, ''))) do update
        set amount = greatest(battle_effects.amount, excluded.amount),
            remaining_turns = greatest(battle_effects.remaining_turns, excluded.remaining_turns),
            label = excluded.label, updated_at = now();

  elsif p_reaction in ('tormenta', 'lamacal', 'magma', 'congelamento') then
    insert into battle_effects(battle_session_id, target_participant_id, source_participant_id, ability_id,
                               kind, attribute, amount, remaining_turns, condition_id, stacks, pct_hp, per_turn_flat, tick, flags)
      select p_battle, p_recipient, p_actor, p_ability, 'condicao', '', 0,
             case p_reaction when 'magma' then 2 else 1 end,
             cc.id, 1, coalesce(cc.pct_hp, 0), coalesce(cc.flat, 0), cc.tick, cc.flags
        from combat_conditions cc
       where cc.id = case p_reaction when 'tormenta' then 'silencio' when 'lamacal' then 'imobilizacao' when 'congelamento' then 'congelado' else 'queimadura' end
      on conflict (target_participant_id, kind, attribute, (coalesce(element, '')), (coalesce(condition_id, ''))) do update
        set remaining_turns = greatest(battle_effects.remaining_turns, excluded.remaining_turns), updated_at = now();

  elsif p_reaction in ('sobrecarga', 'tufao') then
    for v_sec in
      select tp.id as pid from battle_participants tp
       where tp.battle_session_id = p_battle and tp.side = v_side and tp.id <> p_recipient
         and (public.combat_participant_base(tp.id)->>'hp')::int > 0
       order by tp.initiative_total desc, tp.name collate "C", tp.id
       limit case p_reaction when 'sobrecarga' then 1 else 2 end
    loop
      v_out := v_out || public.combat_apply_damage(v_sec.pid, round(p_raw * 0.25)::int);
      if p_reaction = 'tufao' then
        insert into battle_effects(battle_session_id, target_participant_id, source_participant_id, ability_id, kind, attribute, amount, remaining_turns, element)
          values (p_battle, v_sec.pid, p_actor, p_ability, 'marca', '', 1, 2, 'Marine')
          on conflict (target_participant_id, kind, attribute, (coalesce(element, '')), (coalesce(condition_id, ''))) do update
            set remaining_turns = greatest(battle_effects.remaining_turns, excluded.remaining_turns), updated_at = now();
      end if;
    end loop;

  elsif p_reaction like 'luz_%' then
    v_buffs := case p_reaction
      when 'luz_ignis'   then '[["attack",3]]'
      when 'luz_elix'    then '[["intellect",3]]'
      when 'luz_galeo'   then '[["agility",3]]'
      when 'luz_glacis'  then '[["resistance",2],["intellect",2]]'
      when 'luz_marine'  then '[["resistance",2],["agility",2]]'
      when 'luz_granite' then '[["resistance",4]]'
      when 'luz_gaia'    then '[["attack",2],["resistance",2]]'
      when 'luz_umbra'   then '[["attack",4]]'
      else '[]' end::jsonb;
    for v_sec in
      select tp.id as pid, tp.name from battle_participants tp
       where tp.battle_session_id = p_battle and tp.side = v_actor_side and tp.summoner_participant_id is null
         and (public.combat_participant_base(tp.id)->>'hp')::int > 0
    loop
      for b in select value from jsonb_array_elements(v_buffs) loop
        insert into battle_effects(battle_session_id, target_participant_id, source_participant_id, ability_id, kind, attribute, amount, remaining_turns, skip_next_tick)
          values (p_battle, v_sec.pid, p_actor, p_ability, 'buff', b->>0, (b->>1)::int, 2, v_sec.pid = p_actor)
          on conflict (target_participant_id, kind, attribute, (coalesce(element, '')), (coalesce(condition_id, ''))) do update
            set amount = greatest(battle_effects.amount, excluded.amount),
                remaining_turns = greatest(battle_effects.remaining_turns, excluded.remaining_turns),
                skip_next_tick = battle_effects.skip_next_tick or excluded.skip_next_tick,
                label = null, updated_at = now();
        v_out := v_out || jsonb_build_object('kind','buff','target',v_sec.pid,'target_name',v_sec.name,
          'attribute',b->>0,'amount',(b->>1)::int,'duration',2);
      end loop;
    end loop;
  end if;
  return v_out;
end;
$$;
revoke all on function public.combat_reaction_extra(uuid,uuid,uuid,uuid,text,int) from public, anon, authenticated;

-- ---------- 3.5: repetir habilidade e ataque básico (cópias do 25 e do 23) ----------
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
  -- 3.5: personagem repete a mesma habilidade à vontade (o limite é a energia); inimigo e invocação mantêm a recarga.
  if v_actor->>'kind' <> 'character' and v_last_round is not null and v_battle.round_number - v_last_round < v_cd then raise exception 'Habilidade em recarga.'; end if;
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
        if v_reaction in ('vaporizacao','derretimento','incendio') then v_raw := round(v_raw * 1.5); end if;
        if v_reaction in ('sobrecarga','tormenta') then v_raw := round(v_raw * 1.3); end if;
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
      -- 3.5: reações novas (debuff, condição, respingo) e as de Lexus (buff na equipe).
      if v_reaction is not null then
        v_secondary := v_secondary || public.combat_reaction_extra(v_battle.id, p_actor_participant_id, p_ability_id, v_recipient, v_reaction, coalesce(v_raw, 0));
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
  -- 3.5: ataque básico pode repetir (conta no limite de 5 ações do turno).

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
