-- Beta 6.1: Destinos v3 (teste). O mestre sobe a imagem de fundo de cada destino e de cada setor,
-- cria setores (ícone, cor, nome) e subsetores (ícone; a cor vem do setor) e arrasta tudo na tela.
-- Jogador só recebe o que está revelado, e a imagem de um lugar escondido também não chega a ele.
-- Pode rodar mais de uma vez. Não apaga nem sobrescreve nada do que o mestre criou.
begin;

create table if not exists public.dv3_locais (
  id uuid primary key default gen_random_uuid(),
  pai uuid references public.dv3_locais(id) on delete cascade,
  nivel text not null check (nivel in ('destino', 'setor', 'subsetor')),
  nome text not null default '' check (char_length(nome) <= 80),
  descricao text not null default '' check (char_length(descricao) <= 2000),
  icone text not null default 'map-pin',
  cor text not null default '#67e8f9',
  x real not null default 0.5 check (x between 0 and 1),
  y real not null default 0.5 check (y between 0 and 1),
  imagem text,
  revelado boolean not null default false,
  criado_em timestamptz not null default now()
);
create index if not exists dv3_locais_pai on public.dv3_locais (pai);

-- Visível = ele e todos acima dele estão revelados.
create or replace function public.dv3_visivel(alvo uuid)
returns boolean language sql stable security definer set search_path = public as $$
  with recursive cadeia as (
    select id, pai, revelado from dv3_locais where id = alvo
    union all
    select l.id, l.pai, l.revelado from dv3_locais l join cadeia c on l.id = c.pai
  )
  select coalesce(bool_and(revelado), false) from cadeia
$$;
revoke all on function public.dv3_visivel(uuid) from public, anon;
grant execute on function public.dv3_visivel(uuid) to authenticated;

alter table public.dv3_locais enable row level security;
drop policy if exists dv3_locais_ler on public.dv3_locais;
create policy dv3_locais_ler on public.dv3_locais for select to authenticated using (public.is_mestre() or public.dv3_visivel(id));
drop policy if exists dv3_locais_mestre on public.dv3_locais;
create policy dv3_locais_mestre on public.dv3_locais for all to authenticated using (public.is_mestre()) with check (public.is_mestre());
grant select, insert, update, delete on public.dv3_locais to authenticated;
revoke all on public.dv3_locais from anon;

-- Imagens num bucket privado: o jogador só consegue o link de uma imagem de lugar visível.
insert into storage.buckets (id, name, public) values ('destinos-v3', 'destinos-v3', false) on conflict (id) do nothing;
drop policy if exists dv3_imagens_ler on storage.objects;
create policy dv3_imagens_ler on storage.objects for select to authenticated using (
  bucket_id = 'destinos-v3' and (public.is_mestre() or exists (select 1 from public.dv3_locais l where l.imagem = storage.objects.name and public.dv3_visivel(l.id))));
drop policy if exists dv3_imagens_enviar on storage.objects;
create policy dv3_imagens_enviar on storage.objects for insert to authenticated with check (bucket_id = 'destinos-v3' and public.is_mestre());
drop policy if exists dv3_imagens_trocar on storage.objects;
create policy dv3_imagens_trocar on storage.objects for update to authenticated using (bucket_id = 'destinos-v3' and public.is_mestre());
drop policy if exists dv3_imagens_apagar on storage.objects;
create policy dv3_imagens_apagar on storage.objects for delete to authenticated using (bucket_id = 'destinos-v3' and public.is_mestre());

-- Atualiza ao vivo para quem está com a tela aberta.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dv3_locais') then
    alter publication supabase_realtime add table public.dv3_locais;
  end if;
end $$;

-- Menu novo: começa desligado para os jogadores.
insert into public.menus_visiveis (chave, visivel) values ('destinos3', false) on conflict (chave) do nothing;

commit;
