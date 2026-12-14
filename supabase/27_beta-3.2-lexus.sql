-- Beta 3.2: o elemento Aura passa a se chamar Lexus (fichas, habilidades, itens e combate).
-- Idempotente: pode rodar de novo sem efeito. Rode depois do 26.
begin;

-- 0. Validador de habilidades primeiro (mesmo do 25, com Lexus), para o passo 2 passar na checagem.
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
    if k is null or not (k = any(array['dano','cura','escudo','buff','debuff','controle','purificacao','preparacao','movimento','invocacao','energia']))
      or e->>'scaler' is null or not (e->>'scaler' = any(attrs)) then return false; end if;
    if e->'element' <> 'null'::jsonb and not (e->>'element' = any(array['Élix','Gaia','Galeo','Glácis','Granite','Ignis','Marine','Umbra','Lexus'])) then return false; end if;
    if jsonb_typeof(e->'appliesElement') <> 'boolean' then return false; end if;
    if (e->>'appliesElement')::boolean and e->'element' = 'null'::jsonb then return false; end if;
    if k in ('dano','debuff','controle') then
      if e->>'target' is distinct from 'enemy' then return false; end if;
    elsif k = 'energia' then
      if e->>'target' is distinct from 'ally' then return false; end if;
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
      if (e->>'duration')::numeric <> trunc((e->>'duration')::numeric) or (e->>'duration')::numeric not between 1 and 40 then return false; end if;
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

-- 1. Elemento (as fichas apontam pelo id, então só o nome muda).
update public.elements
   set name = 'Lexus',
       description = 'A própria luz. Raríssima, tida por muitos como mito: um poder antigo e primordial.'
 where name = 'Aura';

-- 2. Habilidades e itens guardam o nome do elemento no JSON.
update public.abilities set definition = replace(definition::text, '"Aura"', '"Lexus"')::jsonb
 where definition::text like '%"Aura"%';
update public.items set definition = replace(definition::text, '"Aura"', '"Lexus"')::jsonb
 where definition::text like '%"Aura"%';

-- 3. Partículas: particula_aura vira particula_lexus.
insert into public.combat_conditions (id, name, kind, pct_hp, flat, turns, max_stacks, tick, attribute, amount, flags)
select 'particula_lexus', 'Partículas de Lexus', kind, pct_hp, flat, turns, max_stacks, tick, attribute, amount, flags
  from public.combat_conditions where id = 'particula_aura'
on conflict (id) do nothing;
update public.battle_effects set condition_id = 'particula_lexus' where condition_id = 'particula_aura';
delete from public.combat_conditions where id = 'particula_aura';

-- 4. Marcas em combate e a regra da coluna.
alter table public.battle_effects drop constraint if exists battle_effects_element_ok;
update public.battle_effects set element = 'Lexus' where element = 'Aura';
alter table public.battle_effects add constraint battle_effects_element_ok
  check (element is null or element in ('Élix','Gaia','Galeo','Glácis','Granite','Ignis','Marine','Umbra','Lexus'));

commit;
