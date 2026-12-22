-- Beta 6.0.2: a lista de personagens do menu Objetivos passa a trazer todas as fichas ativas,
-- inclusive as que estão na conta do mestre ou sem dono (antes só vinham as de contas de jogador).
-- Pode rodar mais de uma vez. Não mexe em nenhum objetivo já criado.
begin;

create or replace function public.objetivos_elenco()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'portrait_url', c.portrait_url) order by c.name), '[]'::jsonb)
    from characters c
   where auth.uid() is not null and c.status = 'active'
$$;

revoke all on function public.objetivos_elenco() from public, anon;
grant execute on function public.objetivos_elenco() to authenticated;

commit;
