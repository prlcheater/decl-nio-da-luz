-- Beta 4.3: locais dentro de um setor do mapa (Navegador), com névoa.
-- Aplicar depois do 33. Pode rodar mais de uma vez (não sobrescreve o que o mestre editou).
--
-- Cada local tem um estado, trocado pelo mestre:
--   oculto     = só o ponto "Região não explorada" (nome e texto não saem do banco)
--   localizado = nome e ícone aparecem, mas a névoa continua em cima
--   explorado  = a névoa abre e a descrição aparece
-- A tabela só é lida pelo mestre. O jogador usa map_places_visible(), que corta
-- o que ele ainda não descobriu. Os ids são neutros (p1, p2...) de propósito:
-- eles chegam ao navegador do jogador mesmo com o local oculto.

begin;

create table if not exists public.map_places (
  sector text not null,                -- ex.: 'terra:zona'
  id text not null,                    -- ex.: 'p1'
  sort int not null default 0,
  name text not null default '',
  icon text not null default '',
  description text not null default '',
  author text not null default '',
  status text not null default 'oculto' check (status in ('oculto', 'localizado', 'explorado')),
  updated_at timestamptz not null default now(),
  primary key (sector, id)
);

alter table public.map_places enable row level security;

drop policy if exists map_places_mestre on public.map_places;
create policy map_places_mestre on public.map_places for all to authenticated
  using (is_mestre()) with check (is_mestre());

create or replace function public.map_places_visible(p_sector text)
returns table (id text, status text, name text, icon text, description text, author text)
language sql stable security definer set search_path = public as $$
  select p.id, p.status,
         case when v.mestre or p.status <> 'oculto' then p.name end,
         case when v.mestre or p.status <> 'oculto' then p.icon end,
         case when v.mestre or p.status = 'explorado' then p.description end,
         case when v.mestre or p.status = 'explorado' then p.author end
    from map_places p
   cross join (select coalesce(is_mestre(), false) as mestre) v
   where auth.uid() is not null and p.sector = p_sector
   order by p.sort, p.id;
$$;
revoke all on function public.map_places_visible(text) from public, anon;
grant execute on function public.map_places_visible(text) to authenticated;

insert into public.map_places (sector, id, sort, name, icon, description, author, status) values
  ('terra:zona', 'p1', 1, 'Terminal Boreal', 'trem', 'A última estação da linha. Os trilhos ainda chegam até aqui, mas há muito tempo ninguém desembarca.', '', 'explorado'),
  ('terra:zona', 'p2', 2, 'Hospital', 'hospital', 'Corredores tomados pela mata e pelo silêncio. Os necrófagos fizeram daqui o seu ninho.', '', 'oculto'),
  ('terra:zona', 'p3', 3, 'Distrito Comercial', 'comercio', 'Vitrines quebradas e ruas cobertas de verde. Ainda há o que aproveitar para quem souber procurar.', '', 'oculto'),
  ('terra:zona', 'p4', 4, 'Estaleiro Orbital de Alura', 'estaleiro', 'O grande estaleiro ao norte da cidade, de onde a humanidade lançava suas naves.', '', 'oculto')
on conflict (sector, id) do nothing;

-- 4.3.2: nome corrigido para quem já tinha rodado este patch.
update public.map_places set name = 'Estaleiro Orbital de Alura'
 where sector = 'terra:zona' and id = 'p4' and name = 'Estaleiro Orbital de Aluna';

commit;
