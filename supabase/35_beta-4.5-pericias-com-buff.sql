-- Beta 4.5: perícias com buff.
-- Aplicar depois do 34. Pode rodar mais de uma vez (não sobrescreve o que o mestre editou).
--
-- skills_passive.definition diz o efeito da perícia:
--   {}                                  = narrativa (sem efeito nos números)
--   {"buffs":{"attack":2}}              = soma no traço: Comum +1, Especial +2, Suprema +3
-- A soma das perícias de cada personagem fica em characters.skill_bonuses,
-- mantida por trigger. Ficha, mesa e combate leem esse mesmo número.
-- Resistência e Intelecto também aumentam o PV e o PE máximos.
--
-- Se reaplicar 23, 24, 25 ou 30, rode este de novo depois.

begin;

alter table public.skills_passive add column if not exists definition jsonb not null default '{}'::jsonb;
alter table public.characters add column if not exists skill_bonuses jsonb not null default '{}'::jsonb;

create or replace function public.skill_bonus(p_bonuses jsonb, p_attr text)
returns int language sql immutable as $$
  select coalesce((p_bonuses ->> p_attr)::int, 0)
$$;

-- ---------- soma das perícias ----------
create or replace function public.character_skill_bonuses(p_character uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(attr, total), '{}'::jsonb) from (
    select b.key as attr, sum(least(3, floor((b.value #>> '{}')::numeric)))::int as total
      from character_skills_passive l
      join skills_passive s on s.id = l.skill_id
      cross join lateral jsonb_each(case when jsonb_typeof(s.definition -> 'buffs') = 'object' then s.definition -> 'buffs' else '{}'::jsonb end) b
     where l.character_id = p_character
       and b.key in ('attack','resistance','agility','intellect','charisma')
       and case when jsonb_typeof(b.value) = 'number' then (b.value #>> '{}')::numeric >= 1 else false end
     group by b.key) t
$$;

create or replace function public.sync_skill_bonuses() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_ids uuid[];
begin
  if tg_table_name = 'skills_passive' then
    select array_agg(character_id) into v_ids from character_skills_passive where skill_id = new.id;
  elsif tg_op = 'DELETE' then
    v_ids := array[old.character_id];
  elsif tg_op = 'UPDATE' then
    v_ids := array[old.character_id, new.character_id];
  else
    v_ids := array[new.character_id];
  end if;
  update characters c set skill_bonuses = public.character_skill_bonuses(c.id)
   where c.id = any(v_ids) and c.skill_bonuses is distinct from public.character_skill_bonuses(c.id);
  return null;
end;
$$;

drop trigger if exists sync_skill_bonuses on public.character_skills_passive;
create trigger sync_skill_bonuses after insert or update or delete on public.character_skills_passive
  for each row execute function public.sync_skill_bonuses();

drop trigger if exists sync_skill_bonuses on public.skills_passive;
create trigger sync_skill_bonuses after update of definition on public.skills_passive
  for each row execute function public.sync_skill_bonuses();

revoke all on function public.character_skill_bonuses(uuid) from public, anon, authenticated;
revoke all on function public.sync_skill_bonuses() from public, anon, authenticated;

update public.characters c set skill_bonuses = public.character_skill_bonuses(c.id)
 where c.skill_bonuses is distinct from public.character_skill_bonuses(c.id);

-- ---------- combate: a ficha base já sai com as perícias somadas ----------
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
      'level',c.level,
      'attack',c.attack + public.skill_bonus(c.skill_bonuses,'attack'),
      'resistance',c.resistance + public.skill_bonus(c.skill_bonuses,'resistance'),
      'agility',c.agility + public.skill_bonus(c.skill_bonuses,'agility'),
      'intellect',c.intellect + public.skill_bonus(c.skill_bonuses,'intellect'),
      'charisma',c.charisma + public.skill_bonus(c.skill_bonuses,'charisma'),
      'hp',c.hp_current,'ep',c.ep_current,'tier',null,
      'hp_max',500 + (c.resistance + public.skill_bonus(c.skill_bonuses,'resistance'))*150 + c.level*10,
      'ep_max',300 + (c.intellect + public.skill_bonus(c.skill_bonuses,'intellect'))*100 + c.level*8)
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

-- ---------- cura, regeneração e virada de rodada: mesmo PV/PE máximo ----------
-- Estas funções calculam o máximo do personagem por conta própria. Só essa conta
-- muda; o resto de cada função fica exatamente como está instalado.
do $$
declare
  f record; v_def text;
  c_plain constant text := '(?<![.\w])(resistance\s*\*\s*150|intellect\s*\*\s*100)';
  c_alias constant text := '\mc\.(resistance\s*\*\s*150|intellect\s*\*\s*100)';
begin
  for f in
    select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('combat_condition_tick','combat_condition_tick_all','combat_use_ability','combat_next_turn')
  loop
    v_def := pg_get_functiondef(f.oid);
    v_def := regexp_replace(v_def, '\mc\.(resistance|intellect)\s*\*\s*(150|100)\M',
      '(c.\1 + public.skill_bonus(c.skill_bonuses,''\1''))*\2', 'g');
    v_def := regexp_replace(v_def, '(?<![.\w])(resistance|intellect)\s*\*\s*(150|100)\M',
      '(\1 + public.skill_bonus(skill_bonuses,''\1''))*\2', 'g');
    if v_def ~ c_plain or v_def ~ c_alias or v_def !~ 'skill_bonus\(' then
      raise exception 'Patch 35: não reconheci a conta de PV/PE máximo em %. Nada foi alterado.', f.proname;
    end if;
    execute v_def;
  end loop;
end;
$$;

commit;
