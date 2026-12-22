-- Beta 5.8: o mestre escolhe que menus os jogadores veem, e a música do combate
-- só começa quando o mestre manda.
-- Pode rodar mais de uma vez: não muda a escolha que o mestre já fez no site.

begin;

-- Uma linha por menu ou submenu. Sem linha, vale o padrão do site.
create table if not exists public.menus_visiveis (
  chave text primary key,
  visivel boolean not null,
  updated_at timestamptz not null default now()
);

alter table public.menus_visiveis enable row level security;
drop policy if exists menus_visiveis_ler on public.menus_visiveis;
create policy menus_visiveis_ler on public.menus_visiveis for select to authenticated using (true);
drop policy if exists menus_visiveis_mestre on public.menus_visiveis;
create policy menus_visiveis_mestre on public.menus_visiveis for all to authenticated using (public.is_mestre()) with check (public.is_mestre());
grant select, insert, update, delete on public.menus_visiveis to authenticated;
revoke all on public.menus_visiveis from anon;

-- Como o site estava até aqui: Destinos escondido, o resto à mostra.
insert into public.menus_visiveis (chave, visivel) values
  ('vtt', true), ('ficha', true), ('lores', true), ('metricas', true),
  ('mini-jogos', true), ('natal', true), ('destinos', false)
on conflict (chave) do nothing;

-- O menu dos jogadores muda na hora quando o mestre liga ou desliga.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'menus_visiveis') then
    alter publication supabase_realtime add table public.menus_visiveis;
  end if;
end $$;

-- Hora em que o mestre iniciou a música deste combate (null = ainda em silêncio).
alter table public.battle_sessions add column if not exists music_started_at timestamptz;

commit;
