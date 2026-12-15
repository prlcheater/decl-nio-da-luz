-- ============================================================
-- BETA 3.4 - Cinemáticas
-- ============================================================
-- Aplicar depois do 28. Pode rodar mais de uma vez.
--
-- O mestre cadastra vídeos do YouTube (não listados). Cada cinemática passa por:
--   oculta   -> só o mestre vê (cadastrada, ainda não revelada)
--   ao_vivo  -> o mestre apertou "Revelar": os players online recebem o convite
--               e assistem juntos, sincronizados com o mestre
--   revelada -> a sessão acabou: fica salva para todos reassistirem
-- A sincronia (play/pause/tempo) passa pelo Realtime (broadcast), sem banco.

begin;

create table if not exists public.cinematics (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 80),
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  status text not null default 'oculta' check (status in ('oculta', 'ao_vivo', 'revelada')),
  revealed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.cinematics enable row level security;

-- Player só enxerga o que já foi revelado (ou está sendo revelado agora).
drop policy if exists cinematics_read on public.cinematics;
create policy cinematics_read on public.cinematics for select to authenticated
  using (is_mestre() or status <> 'oculta');

drop policy if exists cinematics_mestre_write on public.cinematics;
create policy cinematics_mestre_write on public.cinematics for all to authenticated
  using (is_mestre()) with check (is_mestre());

-- Realtime: a lista atualiza sozinha quando o mestre revela ou encerra.
do $$
begin
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'cinematics') then
    alter publication supabase_realtime add table public.cinematics;
  end if;
end $$;

commit;
