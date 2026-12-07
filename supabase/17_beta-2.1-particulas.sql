-- ============================================================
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

-- ---------- 0. o 'kind' do catalogo agora aceita 'particula' ----------
alter table public.combat_conditions drop constraint if exists combat_conditions_kind_check;
alter table public.combat_conditions add constraint combat_conditions_kind_check
  check (kind in ('dano_periodico','debuff','buff','estado','particula'));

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

drop function if exists public.combat_use_ability(uuid, uuid, uuid, uuid, uuid, boolean);

create or replace function public.combat_use_ability(p_action_id uuid,
  p_actor_participant_id uuid,
  p_ability_id uuid,
  p_target_participant_id uuid,
  p_ally_target_participant_id uuid default null,
  p_ponto_vital boolean default false,
  p_estourar text default null) returns jsonb language plpgsql security definer set search_path = public as $$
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
begin
  if p_action_id is null then raise exception 'Ação sem identificador.'; end if;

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
    for e in select value from jsonb_array_elements(v_effects) loop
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
        v_raw := (v_cfg_inc * v_level + public.combat_roll_sum(v_n, v_cfg_die)) * (case when v_crit then 2 else 1 end);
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

    insert into battle_ability_cooldowns(battle_session_id, participant_id, ability_id, last_used_round)
      values (v_battle.id, p_actor_participant_id, p_ability_id, v_battle.round_number)
      on conflict (participant_id, ability_id) do update set last_used_round = excluded.last_used_round;
  end if;

  if v_actor->>'kind' = 'character' then
    update characters set ep_current = greatest(0, ep_current - v_cost) where id = (v_actor->>'ref')::uuid;
  else
    update enemy_instances set ep_current = greatest(0, ep_current - v_cost) where id = (v_actor->>'ref')::uuid;
  end if;

  v_result := jsonb_build_object(
    'action_id', p_action_id, 'actor', p_actor_participant_id, 'actor_name', v_actor->>'name',
    'ability_id', p_ability_id, 'ability_name', v_ability.name, 'tier', v_tier,
    'cost', v_cost, 'critico', coalesce(v_crit, false), 'ponto_vital', p_ponto_vital,
    'execution', v_exec, 'effects', v_out);
  insert into battle_actions(id, battle_session_id, actor_participant_id, ability_id, kind, round_number, result)
    values (p_action_id, v_battle.id, p_actor_participant_id, p_ability_id, 'ability', v_battle.round_number, v_result);
  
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

return v_result;
end;
$$;

-- ---------- 1.b helpers das particulas ----------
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

-- ---------- 2. ataque basico (0 PE, dano de habilidade Comum) ----------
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

commit;
