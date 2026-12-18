-- Beta 4.9.1: as condições escolhidas na arma passam a valer no combate.
-- Aplicar depois do 39. Pode rodar mais de uma vez (não mexe em fichas, itens nem habilidades).
--
-- 1. Vale no ataque básico e em habilidade de dano contra inimigo. Só a arma equipada do personagem.
-- 2. Cada condição pega 1 vez por rodada em cada alvo. A arma renova a duração, mas não acumula:
--    quem empilha é a habilidade.
-- 3. Qualidade soma no dano por turno, como a ficha já mostra: Raro +1%, Mítico +2%, Exótico +4%.
-- 4. Condição que prende ou tira a ação (enraizado, congelado, petrificação, atordoamento):
--    25% de chance por rodada em cada alvo. Firme continua resistindo.
-- 5. Condição benéfica (regeneração, foco, purificação) vai para quem usa a arma.
-- 6. Condição de elemento só vale se a arma for daquele elemento.
--
-- Se reaplicar qualquer patch de 15 a 38, rode o 39 e depois este.

begin;

do $$ begin
  if to_regprocedure('public.combat_hit(uuid,uuid,int)') is null or to_regprocedure('public.combat_break_free(uuid)') is null then
    raise exception 'Rode antes o patch 39.';
  end if;
end $$;

-- Aplica as condições da arma de quem bateu. p_self = também as benéficas (só no primeiro alvo da área).
create or replace function public.combat_weapon_conditions(p_battle uuid, p_actor uuid, p_target uuid, p_self boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_round int;
  v_def jsonb;
  v_bonus numeric;
  v_out jsonb := '[]'::jsonb;
  v_item jsonb;
  v_who uuid;
  v_good boolean;
  v_lock boolean;
  v_pure boolean;
  v_n int;
  cc combat_conditions;
begin
  select i.definition, case coalesce(i.definition ->> 'quality', i.category)
           when 'raro' then 0.01 when 'mitico' then 0.02 when 'epico' then 0.02
           when 'exotico' then 0.04 when 'lendario' then 0.04 else 0 end
    into v_def, v_bonus
    from battle_participants bp
    join character_equipment ce on ce.character_id = bp.character_id and ce.slot = 'arma'
    join items i on i.id = ce.item_id
   where bp.id = p_actor and bp.summoner_participant_id is null
   limit 1;
  if jsonb_typeof(v_def -> 'condicoes') is distinct from 'array' then return v_out; end if;
  select round_number into v_round from battle_sessions where id = p_battle;

  for cc in
    select c.* from combat_conditions c
     where c.kind <> 'particula' and c.id in (select jsonb_array_elements_text(v_def -> 'condicoes'))
       and coalesce((select e.element from (values
             ('queimadura','Ignis'),('crepitacao','Ignis'),('brasa','Ignis'),('molhado','Marine'),('afogamento','Marine'),
             ('congelado','Glácis'),('hipotermia','Glácis'),('geada','Glácis'),('germinacao','Gaia'),('esporos','Gaia'),('enraizado','Gaia'),
             ('eletrocucao','Élix'),('sobrecarga','Élix'),('desorientacao','Galeo'),('vendaval','Galeo'),
             ('esmagamento','Granite'),('gravidade','Granite'),('petrificacao','Granite'),
             ('drenagem','Umbra'),('maldicao','Umbra'),('corrosao_sombria','Umbra'),
             ('julgamento','Lexus'),('purificacao','Lexus')) e(id, element) where e.id = c.id), v_def ->> 'element', '')
           = coalesce(v_def ->> 'element', '')
     order by c.id limit 2
  loop
    -- Foco é buff de atributo: no catálogo antigo nem todo benefício tem a marca.
    v_good := coalesce((cc.flags ->> 'beneficial')::boolean, false) or cc.kind = 'buff' or cc.id = 'purificacao';
    continue when v_good and not p_self;
    v_who := case when v_good then p_actor else p_target end;
    continue when coalesce((public.combat_participant_base(v_who) ->> 'hp')::int, 0) <= 0;
    -- Uma vez por rodada em cada alvo (a tentativa que falhou também conta).
    continue when exists (
      select 1 from battle_actions a
       where a.battle_session_id = p_battle and a.actor_participant_id = p_actor and a.round_number = v_round
         and a.result -> 'effects' @> jsonb_build_array(jsonb_build_object('weapon', true, 'condition', cc.id, 'target', v_who)));

    v_lock := coalesce((cc.flags ->> 'blocksAction')::boolean, false) or coalesce((cc.flags ->> 'blocksAbility')::boolean, false)
              or coalesce((cc.flags ->> 'blocksMove')::boolean, false);
    -- Só modificador de atributo (lentidão, geada...): mora na linha de buff/debuff, não na de condição.
    v_pure := coalesce(cc.attribute, '') <> '' and cc.kind in ('buff','debuff');
    v_item := jsonb_build_object('kind', 'condicao', 'condition', cc.id, 'target', v_who, 'turns', cc.turns, 'resisted', false);

    if v_lock and public.combat_has_condition(v_who, cc.id) then
      continue;
    elsif v_lock and random() >= 0.25 then
      v_item := v_item || '{"resisted":true}'::jsonb;
    elsif cc.id <> 'purificacao' and (
         (not v_pure and public.combat_has_condition(v_who, cc.id))
      or (v_pure and exists (select 1 from battle_effects where target_participant_id = v_who and attribute = cc.attribute
            and kind = case when cc.amount >= 0 then 'buff' else 'debuff' end and amount >= abs(cc.amount)))) then
      -- Já está no alvo: renova, sem somar acúmulo.
      update battle_effects set updated_at = clock_timestamp(),
             pct_hp = case when cc.kind = 'dano_periodico' then greatest(pct_hp, (cc.pct_hp + v_bonus) / greatest(1, stacks)) else pct_hp end
       where target_participant_id = v_who and condition_id = cc.id;
      if coalesce(cc.attribute, '') <> '' then
        select greatest(1, count(*)) into v_n from battle_participants where battle_session_id = p_battle and summoner_participant_id is null;
        update battle_effects set updated_at = clock_timestamp(), remaining_turns = greatest(remaining_turns, cc.turns * v_n)
         where target_participant_id = v_who and attribute = cc.attribute
           and kind = case when cc.amount >= 0 then 'buff' else 'debuff' end;
      end if;
    else
      v_item := v_item || public.combat_apply_condition(p_battle, p_actor, null, v_who, cc.id, v_bonus);
    end if;
    v_out := v_out || (v_item || '{"weapon":true}'::jsonb);
  end loop;
  return v_out;
end;
$$;
revoke all on function public.combat_weapon_conditions(uuid,uuid,uuid,boolean) from public, anon, authenticated;

-- ---------- liga nas duas ações ----------
do $$
declare
  r record; v_oid oid; v_n int; v_def text;
begin
  for r in select * from (values
    ('combat_basic_attack', $a$v_out := jsonb_build_array(public.combat_hit(p_actor_participant_id, p_target_participant_id, v_raw));$a$,
      $b$v_out := jsonb_build_array(public.combat_hit(p_actor_participant_id, p_target_participant_id, v_raw)); v_out := v_out || public.combat_weapon_conditions(v_battle.id, p_actor_participant_id, p_target_participant_id, true);$b$),
    ('combat_use_ability', $a$end loop; -- alvos da área$a$,
      $b$if v_effects @> '[{"kind":"dano","target":"enemy"}]'::jsonb then
      v_out := v_out || public.combat_weapon_conditions(v_battle.id, p_actor_participant_id, p_target_participant_id, v_ti = 1);
    end if;
    end loop; -- alvos da área$b$)
  ) t(fn, de, para) loop
    select count(*), min(p.oid::text)::oid into v_n, v_oid
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = r.fn;
    if v_n <> 1 then raise exception 'Patch 40: esperava uma função %, achei %. Nada foi alterado.', r.fn, v_n; end if;
    v_def := replace(pg_get_functiondef(v_oid), chr(13), '');
    continue when position('combat_weapon_conditions(' in v_def) > 0;
    if length(v_def) - length(replace(v_def, r.de, '')) <> length(r.de) then
      raise exception 'Patch 40: não reconheci o trecho de %. Nada foi alterado.', r.fn;
    end if;
    execute replace(v_def, r.de, replace(r.para, chr(13), ''));
  end loop;
end $$;

commit;
