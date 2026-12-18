-- Beta 4.9: revisão do combate.
-- Aplicar depois do 38. Pode rodar mais de uma vez (não mexe em fichas nem habilidades).
--
-- 1. Só petrificação, congelamento e atordoamento (novo) tiram a ação. Enraizado e imobilizado
--    só impedem o movimento. Espasmo deixa de existir.
-- 2. Condições contam os turnos do ALVO (antes, cada passada de vez de qualquer um).
--    Quem sai de um efeito que trava ação ou habilidade fica Firme (imune) até o fim do próximo turno.
-- 3. Tentar se soltar: d20 puro, precisa de 11. Comum e invocação -4, jogador/NPC aliado 0, Elite +2, Boss +6.
-- 4. Dano contínuo: cai uma vez por turno do alvo, começa com 1 acúmulo e ignora a mitigação.
-- 5. Condições que não faziam nada passam a valer (fragilidade, enfraquecimento, sobrecarga,
--    brasa, maldição, drenagem, julgamento, hipotermia, esmagamento, esporos, afogamento).
-- 6. Agilidade dá esquiva: 3% por ponto (até 30%) de receber metade do golpe. Preso não esquiva.
-- 7. Ponto vital e Suprema: uma vez por rodada. Quem caiu não age. Barreira dura 2 turnos.
-- 8. Reação = turno compartilhado com fila: quem reagiu se move e age dentro do turno do outro,
--    e as ações seguem a ordem de chegada. Elite reage 2 vezes por rodada e Boss 3.
-- 9. Invocações: duração conta a cada passada de vez, como buff e debuff (só que mais longa);
--    posições sem sobrepor, cura por turno funciona.
--
-- Se reaplicar qualquer patch de 15 a 38, rode este de novo no fim.

begin;

do $$ begin
  if to_regclass('public.combat_metrics') is null or to_regprocedure('public.combat_reaction_end(uuid)') is null then
    raise exception 'Rode antes o patch 38.';
  end if;
end $$;

-- ---------- catálogo ----------
-- turns = turnos do alvo (nos modificadores de atributo, rodadas).
insert into public.combat_conditions (id, name, kind, pct_hp, flat, turns, max_stacks, tick, attribute, amount, flags) values
  ('atordoamento','Atordoado','estado',null,null,1,1,'nenhum',null,null,'{}'::jsonb),
  ('firmeza','Firme','estado',null,null,1,1,'nenhum',null,null,'{}'::jsonb)
on conflict (id) do nothing;

update public.combat_conditions c set turns = v.turns
  from (values ('lentidao',3),('veneno',4),('sangramento',3),('corrosao',3),('fragilidade',2),('enfraquecimento',3),
    ('regeneracao',3),('foco',2),('queimadura',3),('crepitacao',3),('brasa',2),('molhado',2),('afogamento',2),
    ('congelado',1),('hipotermia',3),('geada',3),('germinacao',4),('esporos',3),('enraizado',1),('eletrocucao',2),
    ('sobrecarga',2),('desorientacao',2),('vendaval',1),('esmagamento',3),('gravidade',2),
    ('petrificacao',1),('atordoamento',1),('firmeza',1),('drenagem',2),('maldicao',3),('corrosao_sombria',3),
    ('julgamento',2),('silencio',1),('medo',1),('imobilizacao',1)) as v(id, turns)
 where c.id = v.id;

update public.combat_conditions set flags = '{"blocksMove":true}'::jsonb where id in ('enraizado','imobilizacao');
update public.combat_conditions set flags = '{"blocksMove":true,"blocksAction":true}'::jsonb where id in ('petrificacao','atordoamento','congelado');
update public.combat_conditions set flags = '{"beneficial":true}'::jsonb where id = 'firmeza';
update public.combat_conditions set attribute = null, amount = null where id = 'congelado';
-- Espasmo saiu do jogo. Habilidade que ainda o cita continua funcionando: o servidor só o ignora.
delete from public.battle_effects where condition_id = 'espasmo';
delete from public.combat_conditions where id = 'espasmo';
update public.combat_conditions set flags = '{"outgoingDamagePct":0.1}'::jsonb where id = 'enfraquecimento';
update public.combat_conditions set flags = '{"healMult":0}'::jsonb where id = 'brasa';
update public.combat_conditions set flags = '{"healMult":0.5}'::jsonb where id = 'maldicao';
update public.combat_conditions set flags = '{"doublesWhenWet":true}'::jsonb where id in ('afogamento','eletrocucao');
-- O dano por turno volta ao valor cheio: agora cai uma vez por turno do alvo, não a cada passada.
update public.combat_conditions c set pct_hp = v.pct
  from (values ('veneno',0.04),('sangramento',0.02),('queimadura',0.05),('crepitacao',0.02),('brasa',0.02),
    ('afogamento',0.03),('hipotermia',0.03),('germinacao',0.02),('esporos',0.01),('eletrocucao',0.03),
    ('esmagamento',0.02),('drenagem',0.03),('maldicao',0.02),('julgamento',0.04),('regeneracao',0.05)) as v(id, pct)
 where c.id = v.id;

-- ---------- duração em turnos do alvo ----------
alter table public.battle_effects add column if not exists own_turns int;
alter table public.battle_effects drop constraint if exists battle_effects_barrier_no_turns;
alter table public.battle_effects add constraint battle_effects_barrier_no_turns
  check ((kind <> 'barreira' or remaining_turns is null) and (kind = 'barreira' or remaining_turns is not null or own_turns is not null));

-- Combate em andamento: converte o que já está em campo (antes de criar o gatilho novo).
drop trigger if exists battle_effects_own_turns on public.battle_effects;
update public.battle_effects e set own_turns = greatest(1, least(cc.turns, e.remaining_turns)), remaining_turns = null
  from public.combat_conditions cc
 where cc.id = e.condition_id and e.own_turns is null and e.remaining_turns is not null
   and cc.kind <> 'particula' and cc.id <> 'purificacao';
update public.battle_effects set own_turns = 2 where kind = 'barreira' and own_turns is null;

create or replace function public.combat_effect_own_turns() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cc combat_conditions;
  v_lock boolean;
begin
  if new.kind not in ('condicao','barreira') then return new; end if;
  if new.kind = 'condicao' then
    select * into cc from combat_conditions where id = new.condition_id;
    if cc.id is null or cc.kind = 'particula' or cc.id = 'purificacao' then return new; end if;
  end if;
  v_lock := coalesce((cc.flags ->> 'blocksAction')::boolean, false) or coalesce((cc.flags ->> 'blocksAbility')::boolean, false);

  if tg_op = 'INSERT' then
    if new.kind = 'barreira' then new.own_turns := coalesce(new.own_turns, 2); return new; end if;
    -- Firme: não pode ser travado de novo por enquanto.
    if v_lock and exists (select 1 from battle_effects where target_participant_id = new.target_participant_id and condition_id = 'firmeza') then
      return null;
    end if;
    new.own_turns := case
      when coalesce((cc.flags ->> 'blocksAction')::boolean, false) then 1
      when v_lock or coalesce((cc.flags ->> 'blocksMove')::boolean, false) then least(2, greatest(1, coalesce(new.remaining_turns, 1)))
      else greatest(1, coalesce(new.remaining_turns, cc.turns)) end;
    new.remaining_turns := null;
    return new;
  end if;

  new.remaining_turns := null;
  if new.updated_at is distinct from old.updated_at and new.own_turns is not distinct from old.own_turns then
    -- Reaplicado. Controle não renova; o resto volta à duração cheia.
    if new.kind = 'barreira' then
      if new.amount >= old.amount then new.own_turns := 2; end if;
    elsif not v_lock and not coalesce((cc.flags ->> 'blocksMove')::boolean, false) then
      new.own_turns := greatest(coalesce(old.own_turns, 1), cc.turns);
    end if;
  end if;
  return new;
end;
$$;
create trigger battle_effects_own_turns before insert or update on public.battle_effects
  for each row execute function public.combat_effect_own_turns();

-- Purificação repetida no mesmo turno também limpa.
create or replace function public.combat_purify_on_apply() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.condition_id = 'purificacao' and (tg_op = 'INSERT' or new.updated_at is distinct from old.updated_at) then
    perform public.combat_cleanse(new.target_participant_id);
  end if;
  return null;
end;
$$;

-- ---------- helpers ----------
create or replace function public.combat_has_condition(p_participant uuid, p_condition text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from battle_effects where target_participant_id = p_participant and condition_id = p_condition);
$$;

-- Soma da flag numérica x acúmulos (fragilidade, enfraquecimento).
create or replace function public.combat_flag_sum(p_participant uuid, p_flag text)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum((cc.flags ->> p_flag)::numeric * b.stacks), 0)
    from battle_effects b join combat_conditions cc on cc.id = b.condition_id
   where b.target_participant_id = p_participant and cc.flags ? p_flag;
$$;

-- Quanto da cura entra: Brasa 0, Maldição metade.
create or replace function public.combat_heal_mult(p_participant uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(min((cc.flags ->> 'healMult')::numeric), 1)
    from battle_effects b join combat_conditions cc on cc.id = b.condition_id
   where b.target_participant_id = p_participant and cc.flags ? 'healMult';
$$;

-- Cura direta (personagem, inimigo ou invocação). Devolve quanto entrou; quem caiu não recebe.
create or replace function public.combat_heal(p_participant uuid, p_amount int)
returns int language plpgsql security definer set search_path = public as $$
declare
  b jsonb := public.combat_participant_base(p_participant);
  v_gain int;
begin
  if b is null or (b ->> 'hp')::int <= 0 then return 0; end if;
  v_gain := greatest(0, least((b ->> 'hp_max')::int - (b ->> 'hp')::int, round(p_amount * public.combat_heal_mult(p_participant))::int));
  if v_gain = 0 then return 0; end if;
  if b ->> 'kind' = 'character' then update characters set hp_current = hp_current + v_gain where id = (b ->> 'ref')::uuid;
  elsif b ->> 'kind' = 'summon' then update battle_participants set summon_hp = summon_hp + v_gain where id = p_participant;
  else update enemy_instances set hp_current = hp_current + v_gain where id = (b ->> 'ref')::uuid; end if;
  return v_gain;
end;
$$;

-- É a vez deste participante (ou do dono desta invocação)?
create or replace function public.combat_is_turn_of(p_battle uuid, p_participant uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select public.combat_current_participant(p_battle) = coalesce(summoner_participant_id, id)
                     from battle_participants where id = p_participant), false);
$$;

-- Firme: imunidade curta depois de um efeito que trava.
create or replace function public.combat_grant_firm(p_battle uuid, p_participant uuid)
returns void language sql security definer set search_path = public as $$
  -- Na própria vez soma o turno atual, para valer até o fim do próximo.
  insert into battle_effects(battle_session_id, target_participant_id, kind, attribute, amount, remaining_turns, condition_id, tick, flags)
    values (p_battle, p_participant, 'condicao', '', 0, 1 + public.combat_is_turn_of(p_battle, p_participant)::int, 'firmeza', 'nenhum', '{"beneficial":true}'::jsonb)
  on conflict (target_participant_id, kind, attribute, (coalesce(element, '')), (coalesce(condition_id, ''))) do nothing;
$$;

-- Purificar também deixa Firme quem estava travado.
create or replace function public.combat_cleanse(p_target uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_n int; v_lock boolean; v_battle uuid;
begin
  v_lock := public.combat_has_flag(p_target, 'blocksAction') or public.combat_has_flag(p_target, 'blocksAbility');
  with gone as (
    delete from battle_effects b
     where b.target_participant_id = p_target
       and (b.kind = 'debuff'
            or (b.kind = 'condicao' and b.condition_id not like 'particula\_%'
                and not coalesce((select (cc.flags ->> 'beneficial')::boolean from combat_conditions cc where cc.id = b.condition_id), false)))
    returning 1)
  select count(*) into v_n from gone;
  if v_lock then
    select battle_session_id into v_battle from battle_participants where id = p_target;
    perform public.combat_grant_firm(v_battle, p_target);
  end if;
  return v_n;
end;
$$;

-- ---------- dano ----------
create or replace function public.combat_damage_core(p_recipient uuid, p_raw int, p_skip_mitigation boolean, p_skip_barrier boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rec jsonb; v_res int; v_mit int := 0; v_raw int; v_after int; v_absorbed int; v_loss int;
  v_barrier battle_effects;
begin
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
  if v_rec->>'kind' = 'character' then
    update characters set hp_current = greatest(0, hp_current - v_loss) where id = (v_rec->>'ref')::uuid;
  elsif v_rec->>'kind' = 'summon' then
    update battle_participants set summon_hp = greatest(0, summon_hp - v_loss) where id = p_recipient;
  else
    update enemy_instances set hp_current = greatest(0, hp_current - v_loss) where id = (v_rec->>'ref')::uuid;
  end if;
  return jsonb_build_object('kind','dano','target',p_recipient,'target_name',v_rec->>'name','raw',v_raw,
    'mitigation',v_mit,'absorbed',v_absorbed,'hp_loss',v_loss,
    'hp_after',greatest(0,(v_rec->>'hp')::int - v_loss),'hp_max',(v_rec->>'hp_max')::int);
end;
$$;

create or replace function public.combat_apply_damage(p_recipient uuid, p_raw int)
returns jsonb language sql security definer set search_path = public as $$
  select public.combat_damage_core(p_recipient, p_raw, false, false);
$$;

-- Golpe direto: enfraquecimento de quem bate e esquiva de quem recebe.
create or replace function public.combat_hit(p_actor uuid, p_target uuid, p_raw int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_raw int := round(p_raw * greatest(0.5, 1 - public.combat_flag_sum(p_actor, 'outgoingDamagePct')));
  v_dodged boolean := false;
begin
  if not public.combat_has_flag(p_target, 'blocksMove') then
    v_dodged := random() < least(0.30, 0.03 * public.combat_effective_attr(p_target, 'agility'));
  end if;
  if v_dodged then v_raw := round(v_raw * 0.5); end if;
  return public.combat_damage_core(p_target, v_raw, false, false) || jsonb_build_object('dodged', v_dodged);
end;
$$;

-- ---------- aplicar condição do catálogo ----------
create or replace function public.combat_apply_condition(p_battle uuid, p_actor uuid, p_ability uuid, p_target uuid, p_condition text, p_bonus numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  cc combat_conditions;
  v_n int;
  v_modifier boolean;
begin
  select * into cc from combat_conditions where id = p_condition;
  v_modifier := coalesce(cc.attribute, '') <> '';
  if v_modifier then
    -- Modificador de atributo: conta passadas de vez, então rodadas x tamanho da fila.
    select greatest(1, count(*)) into v_n from battle_participants where battle_session_id = p_battle and summoner_participant_id is null;
    insert into battle_effects(battle_session_id, target_participant_id, source_participant_id, ability_id, kind, attribute, amount, remaining_turns)
      values (p_battle, p_target, p_actor, p_ability, case when cc.amount >= 0 then 'buff' else 'debuff' end,
              cc.attribute, greatest(1, abs(coalesce(cc.amount, 0))), cc.turns * v_n)
      on conflict (target_participant_id, kind, attribute, (coalesce(element, '')), (coalesce(condition_id, ''))) do update
        set amount = least(battle_effects.amount + excluded.amount, greatest(battle_effects.amount, excluded.amount * greatest(1, cc.max_stacks))),
            remaining_turns = greatest(battle_effects.remaining_turns, excluded.remaining_turns),
            source_participant_id = excluded.source_participant_id, ability_id = excluded.ability_id, updated_at = now();
  end if;
  if not v_modifier or cc.kind not in ('buff','debuff') then
    insert into battle_effects(battle_session_id, target_participant_id, source_participant_id, ability_id,
                               kind, attribute, amount, remaining_turns, condition_id, stacks, pct_hp, per_turn_flat, tick, flags)
      values (p_battle, p_target, p_actor, p_ability, 'condicao', '', 0, cc.turns, cc.id, 1,
              coalesce(cc.pct_hp, 0) + case when cc.kind = 'dano_periodico' then coalesce(p_bonus, 0) else 0 end,
              coalesce(cc.flat, 0), cc.tick, cc.flags)
      on conflict (target_participant_id, kind, attribute, (coalesce(element, '')), (coalesce(condition_id, ''))) do update
        set stacks = least(battle_effects.stacks + 1, greatest(1, cc.max_stacks)),
            remaining_turns = greatest(battle_effects.remaining_turns, excluded.remaining_turns),
            source_participant_id = excluded.source_participant_id, ability_id = excluded.ability_id,
            pct_hp = greatest(battle_effects.pct_hp, excluded.pct_hp), per_turn_flat = excluded.per_turn_flat,
            tick = excluded.tick, flags = excluded.flags, updated_at = now();
  end if;
  return jsonb_build_object('kind', 'condicao', 'condition', cc.id, 'target', p_target, 'turns', cc.turns,
    'resisted', not v_modifier and not public.combat_has_condition(p_target, cc.id));
end;
$$;

-- ---------- fim do turno do alvo: dano e cura contínuos ----------
-- Vale para quem encerrou a vez e para as invocações dele.
create or replace function public.combat_tick_owner(p_battle uuid, p_owner uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_e battle_effects;
  v_base jsonb;
  v_raw int;
  v_item jsonb;
  v_gain int;
  v_done jsonb := '[]'::jsonb;
begin
  for v_e in
    select e.* from battle_effects e join battle_participants p on p.id = e.target_participant_id
     where e.battle_session_id = p_battle and e.kind = 'condicao' and e.tick in ('inicio_turno','fim_turno')
       and (p.id = p_owner or p.summoner_participant_id = p_owner)
     order by e.target_participant_id, e.id for update of e
  loop
    v_base := public.combat_participant_base(v_e.target_participant_id);
    continue when coalesce((v_base ->> 'hp')::int, 0) <= 0;
    v_raw := round(coalesce(v_e.pct_hp, 0) * v_e.stacks * (v_base ->> 'hp_max')::int) + coalesce(v_e.per_turn_flat, 0) * v_e.stacks;
    if coalesce((v_e.flags ->> 'escalating')::boolean, false) then v_raw := v_raw * (1 + least(v_e.applied_ticks, 3)); end if;
    if coalesce((v_e.flags ->> 'doublesWhenWet')::boolean, false) and exists (
         select 1 from battle_effects w where w.target_participant_id = v_e.target_participant_id
            and (w.condition_id = 'molhado' or (w.kind = 'marca' and w.element = 'Marine'))) then
      v_raw := v_raw * 2;
    end if;

    if coalesce((v_e.flags ->> 'beneficial')::boolean, false) then
      v_gain := public.combat_heal(v_e.target_participant_id, v_raw);
      if v_gain > 0 then
        v_done := v_done || jsonb_build_object('condition', v_e.condition_id, 'target', v_e.target_participant_id, 'healed', v_gain);
      end if;
    elsif v_raw > 0 then
      v_item := public.combat_damage_core(v_e.target_participant_id, v_raw, true, coalesce((v_e.flags ->> 'ignoresBarrier')::boolean, false));
      v_done := v_done || (v_item || jsonb_build_object('condition', v_e.condition_id, 'stacks', v_e.stacks));
      if coalesce((v_e.flags ->> 'leeches')::boolean, false) and v_e.source_participant_id is not null then
        v_gain := public.combat_heal(v_e.source_participant_id, round((v_item ->> 'hp_loss')::int * 0.5)::int);
        if v_gain > 0 then
          v_done := v_done || jsonb_build_object('condition', v_e.condition_id, 'target', v_e.source_participant_id, 'healed', v_gain);
        end if;
      end if;
    end if;
    update battle_effects set applied_ticks = applied_ticks + 1 where id = v_e.id;
  end loop;
  return v_done;
end;
$$;

-- ---------- passar o turno ----------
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
  v_own jsonb;
  v_ticks jsonb;
  v_gone jsonb;
  v_round int;
  v_firm uuid[];
  v_id uuid;
begin
  select * into v_battle from battle_sessions where id = p_battle_id and status = 'active' for update;
  if v_battle.id is null then raise exception 'Combate não está ativo.'; end if;
  if v_battle.current_turn_index <> p_expected_index then
    return jsonb_build_object('index', v_battle.current_turn_index, 'round', v_battle.round_number, 'skipped', true);
  end if;
  if not public.is_mestre() then raise exception 'Só o mestre passa o turno.'; end if;
  v_current := public.combat_current_participant(p_battle_id);

  -- 3.5: turno provisório das invocações (4.9: só se alguma puder agir).
  if v_battle.summon_phase is null and exists (
       select 1 from battle_participants
        where battle_session_id = p_battle_id and summoner_participant_id = v_current and summon_hp > 0
          and not public.combat_has_flag(id, 'blocksAction')) then
    update battle_sessions set summon_phase = v_current where id = p_battle_id;
    return jsonb_build_object('index', v_battle.current_turn_index, 'round', v_battle.round_number,
                              'summon_phase', v_current, 'ticks', '[]'::jsonb);
  end if;

  -- 4.9: condições pagam no fim do turno do alvo.
  v_ticks := public.combat_tick_owner(p_battle_id, v_current);

  -- 4.9: efeitos que contam turnos do alvo (e das invocações dele).
  with expired as (
    delete from battle_effects e using battle_participants p
     where p.id = e.target_participant_id and e.battle_session_id = p_battle_id and e.own_turns <= 1
       and (p.id = v_current or p.summoner_participant_id = v_current)
     returning e.target_participant_id, e.kind, e.attribute, e.element, e.label, e.condition_id
  ) select coalesce(jsonb_agg(jsonb_build_object('target',x.target_participant_id,'kind',x.kind,'attribute',x.attribute,
                                                 'element',x.element,'label',x.label,'condition',x.condition_id)), '[]'::jsonb),
           array_agg(distinct x.target_participant_id) filter (where coalesce((cc.flags ->> 'blocksAction')::boolean, false)
                                                                  or coalesce((cc.flags ->> 'blocksAbility')::boolean, false))
      into v_own, v_firm from expired x left join combat_conditions cc on cc.id = x.condition_id;
  update battle_effects e set own_turns = e.own_turns - 1 from battle_participants p
   where p.id = e.target_participant_id and e.battle_session_id = p_battle_id and e.own_turns > 1
     and (p.id = v_current or p.summoner_participant_id = v_current);

  -- 3.1: modificadores, marcas e partículas contam a cada passada de vez.
  with expired as (
    delete from battle_effects
     where battle_session_id = p_battle_id and remaining_turns = 1 and not skip_next_tick
     returning target_participant_id, kind, attribute, element, label, condition_id
  ) select v_own || coalesce(jsonb_agg(jsonb_build_object('target',target_participant_id,'kind',kind,'attribute',attribute,
                                                 'element',element,'label',label,'condition',condition_id)), '[]'::jsonb)
      into v_expired from expired;
  update battle_effects set remaining_turns = remaining_turns - 1
   where battle_session_id = p_battle_id and remaining_turns > 1 and not skip_next_tick;
  update battle_effects set skip_next_tick = false where battle_session_id = p_battle_id and skip_next_tick;

  -- Invocações contam a cada passada de vez, como buff e debuff (a passada em que nasceram não conta).
  with gone as (
    delete from battle_participants where battle_session_id = p_battle_id and summoner_participant_id is not null
       and not summon_fresh and summon_turns <= 1 returning name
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
  foreach v_id in array coalesce(v_firm, '{}') loop perform public.combat_grant_firm(p_battle_id, v_id); end loop;

  -- Rodada nova: elementalista de pé recupera 20% da energia e 3% da vida.
  if v_wrap then
    update characters c
       set ep_current = least(300 + (c.intellect + public.skill_bonus(c.skill_bonuses,'intellect'))*100 + c.level*8,
                              c.ep_current + round((300 + (c.intellect + public.skill_bonus(c.skill_bonuses,'intellect'))*100 + c.level*8) * 0.20)),
           hp_current = least(500 + (c.resistance + public.skill_bonus(c.skill_bonuses,'resistance'))*150 + c.level*10,
                              c.hp_current + round((500 + (c.resistance + public.skill_bonus(c.skill_bonuses,'resistance'))*150 + c.level*10) * 0.03
                                * public.combat_heal_mult(p.id)))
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

-- ---------- reação: turno compartilhado ----------
-- Elite reage 2 vezes por rodada e Boss 3; todos somam as reações extras.
create or replace function public.combat_reaction_total(p_participant uuid, p_round int)
returns int language sql stable security definer set search_path = public as $$
  select case public.combat_participant_base(p_participant) ->> 'tier' when 'boss' then 3 when 'elite' then 2 else 1 end
       + coalesce((select extra from battle_reaction_bonus where participant_id = p_participant and until_round >= p_round), 0);
$$;

-- Abre uma reação. Uso interno: quem chama já travou o combate.
create or replace function public.combat_open_reaction(p_battle battle_sessions, p_participant uuid, p_closed boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_used int;
  v_total int := public.combat_reaction_total(p_participant, p_battle.round_number);
  v_seq bigint;
begin
  select count(*) into v_used from battle_reactions
   where battle_session_id = p_battle.id and participant_id = p_participant and round_number = p_battle.round_number;
  if v_used >= v_total then
    raise exception '%', case when v_total = 1 then 'Reação já usada nesta rodada.' else 'Todas as reações desta rodada já foram usadas.' end;
  end if;
  insert into battle_reactions(battle_session_id, participant_id, round_number, slot, turn_index, closed)
    values (p_battle.id, p_participant, p_battle.round_number, v_used + 1, p_battle.current_turn_index, p_closed)
    returning seq into v_seq;
  return jsonb_build_object('participant', p_participant, 'round', p_battle.round_number,
    'used', v_used + 1, 'total', v_total, 'turn', p_battle.current_turn_index, 'seq', v_seq);
end;
$$;

create or replace function public.combat_react(p_participant uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_battle battle_sessions;
  v_part battle_participants;
begin
  select * into v_part from battle_participants where id = p_participant;
  if v_part.id is null then raise exception 'Participante não está no combate.'; end if;
  select * into v_battle from battle_sessions where id = v_part.battle_session_id and status = 'active' for update;
  if v_battle.id is null then raise exception 'Combate não está ativo.'; end if;
  if not public.combat_controls(p_participant) then raise exception 'Você não controla este personagem.'; end if;
  if v_part.summoner_participant_id is not null then raise exception 'Invocação não reage: ela age no turno do dono.'; end if;
  if public.combat_current_participant(v_battle.id) = p_participant then raise exception 'Já é a vez deste personagem.'; end if;
  if coalesce((public.combat_participant_base(p_participant) ->> 'hp')::int, 1) <= 0 then raise exception 'Quem caiu não reage.'; end if;
  if public.combat_has_flag(p_participant, 'blocksAction') then
    raise exception 'Incapacitado: tente se soltar antes de reagir.';
  end if;
  if exists (select 1 from battle_reactions where battle_session_id = v_battle.id and participant_id = p_participant
              and round_number = v_battle.round_number and turn_index = v_battle.current_turn_index
              and not closed and not (basic_used and ability_used)) then
    raise exception 'Já está na fila de reação.';
  end if;
  return public.combat_open_reaction(v_battle, p_participant, false) || jsonb_build_object('name', v_part.name);
end;
$$;
revoke all on function public.combat_react(uuid) from public, anon;
grant execute on function public.combat_react(uuid) to authenticated;

-- Está dividindo o turno atual? (reagiu e ainda não concluiu)
create or replace function public.combat_sharing_turn(p_battle uuid, p_participant uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from battle_reactions r join battle_sessions s on s.id = r.battle_session_id
    where s.id = p_battle and r.participant_id = p_participant and not r.closed
      and r.round_number = s.round_number and r.turn_index = s.current_turn_index);
$$;

-- Ponta da fila: quem clicou primeiro e ainda tem o que fazer (caído ou sem ação não segura a fila).
create or replace function public.combat_reaction_head(p_battle uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select r.id from battle_reactions r join battle_sessions s on s.id = r.battle_session_id
   where s.id = p_battle and r.round_number = s.round_number and r.turn_index = s.current_turn_index
     and not r.closed and not (r.basic_used and r.ability_used)
     and r.participant_id is distinct from public.combat_current_participant(p_battle)
     and coalesce((public.combat_participant_base(r.participant_id) ->> 'hp')::int, 0) > 0
     and not public.combat_has_flag(r.participant_id, 'blocksAction')
   order by r.seq limit 1
$$;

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
  if (case when p_ability is null then v_row.basic_used else v_row.ability_used end) then
    raise exception '%', case when p_ability is null then 'O ataque básico desta reação já foi usado.' else 'A habilidade desta reação já foi usada.' end;
  end if;
  v_head := public.combat_reaction_head(p_battle);
  if v_head is not null and v_head <> v_row.id then
    raise exception 'Aguarde: % reage primeiro.',
      (select p.name from battle_reactions r join battle_participants p on p.id = r.participant_id where r.id = v_head);
  end if;
  update battle_reactions set basic_used = basic_used or p_ability is null, ability_used = ability_used or p_ability is not null
   where id = v_row.id;
end;
$$;

-- Uma vez por rodada; conta o turno e as reações juntos.
create or replace function public.combat_vital_gate(p_battle uuid, p_actor uuid, p_vital boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_vital, false) and exists (
       select 1 from battle_actions a join battle_sessions s on s.id = a.battle_session_id
        where s.id = p_battle and a.actor_participant_id = p_actor and a.round_number = s.round_number
          and a.kind = 'ability' and (a.result ->> 'ponto_vital')::boolean) then
    raise exception 'Ponto vital já usado nesta rodada.';
  end if;
end;
$$;

-- ---------- mover token: na vez do dono ou dividindo o turno ----------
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
    if public.combat_has_flag(v_participant, 'blocksMove') then
      raise exception 'Preso: este personagem não pode se mover agora.';
    end if;
    if coalesce((public.combat_participant_base(v_participant) ->> 'hp')::int, 0) <= 0 then raise exception 'Quem caiu não se move.'; end if;
    if public.combat_current_participant(v_battle) is distinct from v_owner and not public.combat_sharing_turn(v_battle, v_participant) then
      raise exception 'Só dá para mover na sua vez ou reagindo.';
    end if;
  end if;

  update battle_tokens
     set x = least(1, greatest(0, p_x)), y = least(1, greatest(0, p_y))
   where id = p_token_id;
end;
$$;
revoke all on function public.vtt_move_token(uuid, double precision, double precision) from public, anon;
grant execute on function public.vtt_move_token(uuid, double precision, double precision) to authenticated;

-- ---------- tentar se soltar ----------
-- Uma tentativa por rodada. Na própria vez ou dividindo o turno não custa nada a mais;
-- fora dela, quem está sem ação gasta uma reação (e, se conseguir, já entra no turno).
create or replace function public.combat_break_free(p_participant uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_battle battle_sessions;
  v_part battle_participants;
  v_base jsonb;
  v_noact boolean;
  v_inturn boolean;
  v_mod int;
  v_roll int;
  v_ok boolean;
  v_item jsonb;
begin
  select * into v_part from battle_participants where id = p_participant;
  if v_part.id is null then raise exception 'Participante não está no combate.'; end if;
  select * into v_battle from battle_sessions where id = v_part.battle_session_id and status = 'active' for update;
  if v_battle.id is null then raise exception 'Combate não está ativo.'; end if;
  if not public.combat_controls(p_participant) then raise exception 'Você não controla este personagem.'; end if;
  v_base := public.combat_participant_base(p_participant);
  if (v_base ->> 'hp')::int <= 0 then raise exception 'Quem caiu não pode se soltar.'; end if;
  v_noact := public.combat_has_flag(p_participant, 'blocksAction');
  if not v_noact and not public.combat_has_flag(p_participant, 'blocksMove') then raise exception 'Nada prende este personagem.'; end if;
  if exists (select 1 from battle_actions where battle_session_id = v_battle.id and round_number = v_battle.round_number
              and kind = 'turn' and result ->> 'soltar' = p_participant::text) then
    raise exception 'Já tentou se soltar nesta rodada.';
  end if;
  v_inturn := public.combat_current_participant(v_battle.id) = coalesce(v_part.summoner_participant_id, v_part.id)
              or public.combat_sharing_turn(v_battle.id, p_participant);
  if not v_inturn and (not v_noact or v_part.summoner_participant_id is not null) then
    raise exception 'Reaja ou espere a sua vez para tentar se soltar.';
  end if;

  v_mod := case when v_base ->> 'kind' = 'character' then 0
    when v_base ->> 'kind' = 'enemy' and v_base ->> 'tier' = 'boss' then 6
    when v_base ->> 'kind' = 'enemy' and v_base ->> 'tier' = 'elite' then 2
    when v_base ->> 'kind' = 'enemy' and v_base ->> 'side' = 'aliado' then 0
    else -4 end;
  v_roll := 1 + floor(random() * 20)::int;
  v_ok := v_roll = 20 or (v_roll > 1 and v_roll + v_mod >= 11);
  if not v_inturn then perform public.combat_open_reaction(v_battle, p_participant, not v_ok); end if;
  if v_ok then
    delete from battle_effects e using combat_conditions cc
     where cc.id = e.condition_id and e.target_participant_id = p_participant
       and (coalesce((cc.flags ->> 'blocksMove')::boolean, false) or coalesce((cc.flags ->> 'blocksAction')::boolean, false));
    if v_noact then perform public.combat_grant_firm(v_battle.id, p_participant); end if;
  end if;
  v_item := jsonb_build_object('kind','soltar','target',p_participant,'target_name',v_part.name,
    'roll',v_roll,'modifier',v_mod,'total',v_roll + v_mod,'success',v_ok);
  -- kind = 'turn' de propósito: não conta como ação nem passa pela trava de incapacitado.
  insert into battle_actions(id, battle_session_id, actor_participant_id, kind, round_number, result)
    values (gen_random_uuid(), v_battle.id, null, 'turn', v_battle.round_number,
            jsonb_build_object('soltar', p_participant, 'effects', jsonb_build_array(v_item)));
  return v_item;
end;
$$;
revoke all on function public.combat_break_free(uuid) from public, anon;
grant execute on function public.combat_break_free(uuid) to authenticated;

-- ---------- invocações ----------
-- Duração da habilidade x tamanho da fila = passadas de vez (patch 25). Uma versão de teste deste
-- patch contava turnos do dono e tirava o gatilho: aqui ele volta e o que está em campo é convertido.
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'battle_participants_summon_scale') then
    update public.battle_participants p set summon_turns = p.summon_turns * greatest(1, (
        select count(*) from public.battle_participants q where q.battle_session_id = p.battle_session_id and q.summoner_participant_id is null))::int
     where p.summoner_participant_id is not null;
    create trigger battle_participants_summon_scale before insert on public.battle_participants
      for each row execute function public.combat_summon_scale();
  end if;
end $$;

-- Lugar livre em volta do dono, para uma marionete não nascer em cima da outra.
create or replace function public.combat_summon_spot(p_owner uuid, out x double precision, out y double precision)
language plpgsql stable security definer set search_path = public as $$
declare
  v_tok battle_tokens;
begin
  select * into v_tok from battle_tokens where participant_id = p_owner;
  for i in 1 .. 12 loop
    x := least(1, greatest(0, v_tok.x + v_tok.size * 0.9 * (case when i % 2 = 1 then 1 else -1 end) * (((i - 1) % 6) / 2 + 1)));
    y := least(1, greatest(0, v_tok.y + v_tok.size * (case when i <= 6 then 0.6 else 1.6 end)));
    exit when not exists (select 1 from battle_tokens t where t.battle_session_id = v_tok.battle_session_id and t.participant_id <> p_owner
                           and abs(t.x - combat_summon_spot.x) < v_tok.size * 0.5 and abs(t.y - combat_summon_spot.y) < v_tok.size * 0.5);
  end loop;
end;
$$;

-- ---------- trechos trocados nas funções de ação ----------
do $$
declare
  r record; v_oid oid; v_n int; v_def text; v_a int; v_b int;
  c_ini constant text := $a$if coalesce(v_condrow.attribute, '') <> '' then$a$;
  c_fim constant text := $a$'turns', v_condrow.turns);$a$;
begin
  for r in select * from (values
    (1, 'combat_use_ability', $a$perform public.combat_act_gate(v_battle.id, p_actor_participant_id, p_ability_id);$a$,
      $b$perform public.combat_act_gate(v_battle.id, p_actor_participant_id, p_ability_id); perform public.combat_vital_gate(v_battle.id, p_actor_participant_id, p_ponto_vital);$b$),
    (2, 'combat_use_ability', $a$v_item := public.combat_apply_damage(v_recipient, v_raw) || jsonb_build_object('scaler', e->>'scaler');$a$,
      $b$v_item := public.combat_hit(p_actor_participant_id, v_recipient, v_raw) || jsonb_build_object('scaler', e->>'scaler');$b$),
    (3, 'combat_use_ability', $a$if v_reaction = 'germinacao' then v_raw := round(v_raw * 1.5); end if;$a$,
      $b$if v_reaction = 'germinacao' then v_raw := round(v_raw * 1.5); end if; v_raw := round(v_raw * public.combat_heal_mult(v_recipient));$b$),
    (4, 'combat_use_ability', $a$if v_actor->>'kind' <> 'character' then v_cost := 0; end if;$a$,
      $b$if public.combat_has_condition(p_actor_participant_id, 'sobrecarga') then v_cost := round(v_cost * 1.25); end if; if v_actor->>'kind' <> 'character' then v_cost := 0; end if;$b$),
    (5, 'combat_use_ability', $a$if v_actor->>'kind' <> 'character' and v_last_round is not null$a$,
      $b$if v_actor->>'kind' <> 'character' and public.combat_has_condition(p_actor_participant_id, 'sobrecarga') then v_cd := v_cd + 1; end if; if v_actor->>'kind' <> 'character' and v_last_round is not null$b$),
    (6, 'combat_use_ability', $a$v_item := jsonb_build_object('kind','controle','state',e->>'state',$a$,
      $b$v_item := jsonb_build_object('kind','controle','resisted',not public.combat_has_condition(v_recipient, e->>'state'),'state',e->>'state',$b$),
    (7, 'combat_use_ability', $a$v_pct := case v_tier when 'suprema' then 0.01 when 'sintetica' then 0.005 when 'especial' then 0.005 else 0 end;$a$,
      $b$v_pct := case v_tier when 'suprema' then 0.02 when 'sintetica' then 0.01 when 'especial' then 0.01 else 0 end;$b$),
    (8, 'combat_basic_attack', $a$public.combat_apply_damage(p_target_participant_id, v_raw)$a$, $b$public.combat_hit(p_actor_participant_id, p_target_participant_id, v_raw)$b$),
    (9, 'combat_summon_attack', $a$public.combat_apply_damage(p_target_participant_id, v_raw)$a$, $b$public.combat_hit(p_summon_id, p_target_participant_id, v_raw)$b$),
    (10, 'combat_summon', $a$least(1, greatest(0, v_tok.x + v_tok.size * 0.9 * (case when i % 2 = 1 then 1 else -1 end) * ((i + 1) / 2))),$a$, $b$(public.combat_summon_spot(p_actor)).x,$b$),
    (11, 'combat_summon', $a$least(1, greatest(0, v_tok.y + v_tok.size * 0.6)),$a$, $b$(public.combat_summon_spot(p_actor)).y,$b$),
    (12, 'combat_summon', $a$summon_hp_max, summon_turns, summon_fresh, created_at)$a$, $b$summon_hp_max, summon_turns, created_at)$b$),
    (13, 'combat_summon', $a$v_hp, v_hp, p_turns, public.combat_is_turn_of(p_battle, p_actor), clock_timestamp())$a$, $b$v_hp, v_hp, p_turns, clock_timestamp())$b$),
    (14, 'valid_ability_definition', $a$not in ('medo','imobilizacao','silencio')$a$, $b$not in ('medo','imobilizacao','silencio','atordoamento')$b$)
  ) t(ord, fn, de, para) order by ord loop
    select count(*), min(p.oid::text)::oid into v_n, v_oid
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = r.fn;
    if v_n <> 1 then raise exception 'Patch 39: esperava uma função %, achei %. Nada foi alterado.', r.fn, v_n; end if;
    v_def := replace(pg_get_functiondef(v_oid), chr(13), '');
    continue when position(r.para in v_def) > 0;
    if length(v_def) - length(replace(v_def, r.de, '')) <> length(r.de) then
      raise exception 'Patch 39: não reconheci o trecho % de %. Nada foi alterado.', r.ord, r.fn;
    end if;
    execute replace(v_def, r.de, r.para);
  end loop;

  -- Condições da habilidade: benéfica vai para o aliado (ou quem usa), nociva só para o adversário.
  select min(p.oid::text)::oid into v_oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'combat_use_ability';
  v_def := replace(pg_get_functiondef(v_oid), chr(13), '');
  if position('combat_apply_condition(' in v_def) = 0 then
    v_a := position(c_ini in v_def);
    v_b := position(c_fim in v_def);
    if v_a = 0 or v_b < v_a or length(v_def) - length(replace(v_def, c_fim, '')) <> length(c_fim) then
      raise exception 'Patch 39: não reconheci o bloco de condições. Nada foi alterado.';
    end if;
    execute left(v_def, v_a - 1)
      || $b$continue when case when coalesce((v_condrow.flags ->> 'beneficial')::boolean, false) then v_has_hostile and v_ti > 1 else not v_has_hostile end;
      v_out := v_out || public.combat_apply_condition(v_battle.id, p_actor_participant_id, p_ability_id,
        case when v_has_hostile and coalesce((v_condrow.flags ->> 'beneficial')::boolean, false) then v_ally
             else coalesce(p_target_participant_id, v_ally, p_actor_participant_id) end, v_condrow.id, v_pct);$b$
      || substr(v_def, v_b + length(c_fim));
  end if;
end $$;

-- Funções internas: só o servidor chama.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure::text as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('combat_effect_own_turns','combat_has_condition','combat_flag_sum','combat_heal_mult',
              'combat_heal','combat_grant_firm','combat_is_turn_of','combat_cleanse','combat_damage_core','combat_apply_damage','combat_hit','combat_apply_condition','combat_tick_owner',
              'combat_reaction_total','combat_open_reaction','combat_sharing_turn','combat_reaction_head','combat_act_gate','combat_vital_gate','combat_summon_spot') loop
    execute 'revoke all on function ' || f.sig || ' from public, anon, authenticated';
  end loop;
end $$;

commit;
