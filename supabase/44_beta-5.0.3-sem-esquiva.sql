-- Beta 5.0.3: fim da esquiva. Todo golpe que acerta causa o dano cheio (antes da resistência e do escudo).
-- Aplicar depois do 43. Pode rodar mais de uma vez (só troca uma função).
-- Se reaplicar o 39, rode do 40 ao 43 e depois este: o 39 traz a esquiva de volta.

begin;

do $$ begin
  if to_regprocedure('public.combat_hit(uuid,uuid,int)') is null
     or to_regprocedure('public.combat_metric_portraits(uuid)') is null then
    raise exception 'Rode antes o patch 43.';
  end if;
end $$;

-- Golpe direto: só o enfraquecimento de quem bate.
create or replace function public.combat_hit(p_actor uuid, p_target uuid, p_raw int)
returns jsonb language sql security definer set search_path = public as $$
  select public.combat_damage_core(p_target,
    round(p_raw * greatest(0.5, 1 - public.combat_flag_sum(p_actor, 'outgoingDamagePct')))::int, false, false);
$$;
revoke all on function public.combat_hit(uuid, uuid, int) from public, anon, authenticated;

commit;
