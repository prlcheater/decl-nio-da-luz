-- ============================================================
-- BETA 3.1 - Trilha sonora do combate
-- ============================================================
-- Aplicar depois do 25. Pode rodar mais de uma vez. Mexe no Storage (como o 10).
--
-- O mestre sobe as faixas (MP3/OGG) pela mesa de combate. Elas tocam só no VTT,
-- em ordem aleatória e iguais para todos: cada aparelho calcula a faixa e o
-- ponto pela hora (sem servidor de áudio). Volume e mudo são de cada um.

begin;

create table if not exists public.battle_music_tracks (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  path text not null,
  url text not null,
  duration_s numeric(8,2) not null check (duration_s > 0 and duration_s < 3600),
  created_at timestamptz not null default now()
);

alter table public.battle_music_tracks enable row level security;
drop policy if exists battle_music_tracks_read on public.battle_music_tracks;
create policy battle_music_tracks_read on public.battle_music_tracks for select to authenticated using (true);
drop policy if exists battle_music_tracks_write on public.battle_music_tracks;
create policy battle_music_tracks_write on public.battle_music_tracks for all to authenticated
  using (public.is_mestre()) with check (public.is_mestre());

insert into storage.buckets (id, name, public)
values ('trilhas', 'trilhas', true)
on conflict (id) do update set public = true;

drop policy if exists trilhas_storage_read on storage.objects;
create policy trilhas_storage_read on storage.objects
  for select using (bucket_id = 'trilhas');

drop policy if exists trilhas_storage_write on storage.objects;
create policy trilhas_storage_write on storage.objects
  for insert to authenticated
  with check (bucket_id = 'trilhas' and public.is_mestre());

drop policy if exists trilhas_storage_delete on storage.objects;
create policy trilhas_storage_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'trilhas' and public.is_mestre());

commit;
