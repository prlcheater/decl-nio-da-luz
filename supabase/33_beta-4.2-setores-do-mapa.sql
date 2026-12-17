-- Beta 4.2: descrições dos setores do mapa (Navegador).
-- Cada setor tem um texto e o autor da frase (uma figura do mundo).
-- Todos leem; só o mestre edita. Pode rodar mais de uma vez.

create table if not exists public.map_sectors (
  id text primary key,                 -- ex.: 'terra:cidade'
  description text not null default '',
  author text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.map_sectors enable row level security;

drop policy if exists map_sectors_read on public.map_sectors;
create policy map_sectors_read on public.map_sectors for select to authenticated
  using (true);

drop policy if exists map_sectors_mestre_write on public.map_sectors;
create policy map_sectors_mestre_write on public.map_sectors for all to authenticated
  using (is_mestre()) with check (is_mestre());

-- Textos iniciais (não sobrescreve o que o mestre já editou).
insert into public.map_sectors (id, description, author) values
  ('terra:cidade', 'Último baluarte da humanidade, lar do que restou dela. Pessoas comuns ainda tentam levar a vida normalmente e, apesar de toda a dor causada pela ambição da raça humana, seguem sorrindo...', 'Vladlena Altair'),
  ('terra:artefato', 'Uma base de pesquisas avançadas construída na era dourada da Terra. Aqui fomos celebrados por maravilhas da tecnologia e por avanços da medicina e da computação. Perdida há muito tempo, ela guarda um artefato singular para a humanidade.', 'Clóvis Bray'),
  ('terra:meridiam', 'Um dos projetos mais lindos já construídos pelas nações: um porto integrado a um cosmódromo de lançamento espacial. Um dos pontos de chegada e saída da Terra mais lindos que já contemplei.', 'Isla Mikhailovna'),
  ('terra:zona', 'A maior cidade construída pela união russa, americana e canadense. Uma metrópole engolida pela vegetação após dois séculos de Matéria Negra, dominada pelo pior inimigo da humanidade.', 'Thea Morgan'),
  ('terra:nulo', '', '')
on conflict (id) do nothing;
