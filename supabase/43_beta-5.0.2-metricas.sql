-- Beta 5.0.2: Métricas precisas e iguais para todos.
-- Aplicar depois do 42. Pode rodar mais de uma vez (não mexe em fichas nem nos combates já salvos).
--
-- 1. O log do dano guarda a vida que o alvo tinha (hp_before) e de quem era o escudo (barrier_source).
-- 2. O log do dano e da cura por turno guarda quem aplicou (source).
-- 3. Retratos do elenco de um combate das Métricas, inclusive dos antigos.
--
-- Se reaplicar qualquer patch de 15 a 39, rode do 39 ao 42 e depois este.

begin;

do $$ begin
  if to_regclass('public.combat_metrics') is null
     or not exists (select 1 from pg_proc where proname = 'combat_act_gate' and prosrc like '%uma ação por reação%') then
    raise exception 'Rode antes o patch 42.';
  end if;
end $$;

do $$
declare
  r record; v_oid oid; v_n int; v_def text;
begin
  for r in select * from (values
    (1, 'combat_damage_core', $a$'mitigation',v_mit,'absorbed',v_absorbed,'hp_loss',v_loss,$a$,
      $b$'mitigation',v_mit,'absorbed',v_absorbed,'hp_loss',v_loss,'hp_before',(v_rec->>'hp')::int,
    'barrier_source',case when v_absorbed > 0 then v_barrier.source_participant_id end,$b$),
    (2, 'combat_tick_owner', $a$'target', v_e.target_participant_id, 'healed', v_gain)$a$,
      $b$'target', v_e.target_participant_id, 'healed', v_gain, 'source', v_e.source_participant_id)$b$),
    (3, 'combat_tick_owner', $a$'condition', v_e.condition_id, 'stacks', v_e.stacks)$a$,
      $b$'condition', v_e.condition_id, 'stacks', v_e.stacks, 'source', v_e.source_participant_id)$b$),
    (4, 'combat_tick_owner', $a$'target', v_e.source_participant_id, 'healed', v_gain)$a$,
      $b$'target', v_e.source_participant_id, 'healed', v_gain, 'source', v_e.source_participant_id)$b$)
  ) t(ord, fn, de, para) order by ord loop
    select count(*), min(p.oid::text)::oid into v_n, v_oid
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = r.fn;
    if v_n <> 1 then raise exception 'Patch 43: esperava uma função %, achei %. Nada foi alterado.', r.fn, v_n; end if;
    v_def := replace(pg_get_functiondef(v_oid), chr(13), '');
    continue when position(replace(r.para, chr(13), '') in v_def) > 0;
    if length(v_def) - length(replace(v_def, r.de, '')) <> length(r.de) then
      raise exception 'Patch 43: não reconheci o trecho % de %. Nada foi alterado.', r.ord, r.fn;
    end if;
    execute replace(v_def, r.de, replace(r.para, chr(13), ''));
  end loop;
end $$;

-- Só de combate já encerrado e salvo, e só de aliado: é o que o resumo mostra.
create or replace function public.combat_metric_portraits(p_id uuid)
returns table(participant_id uuid, portrait_url text)
language sql stable security definer set search_path = public as $$
  select p.id, c.portrait_url
    from battle_participants p
    join characters c on c.id = p.character_id
    join battle_sessions s on s.id = p.battle_session_id
   where p.battle_session_id = p_id and p.side = 'aliado' and c.portrait_url is not null
     and s.status = 'ended' and exists (select 1 from combat_metrics m where m.id = p_id);
$$;
revoke all on function public.combat_metric_portraits(uuid) from public, anon;
grant execute on function public.combat_metric_portraits(uuid) to authenticated;

commit;
