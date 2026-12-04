-- ============================================================
-- BETA 1.7 - Itens: qualidade + atributos afetados
-- ============================================================
-- Aplicar depois de 13. Pode rodar mais de uma vez.
--
-- Qualidades (degrau de bônus em cada atributo afetado):
--   regular = 0 · raro = +1 · mitico = +2 · exotico = +4
-- `definition` guarda { "quality": "raro", "traits": ["attack","agility"] }.
-- Se `traits` estiver vazio, o item não altera atributo nenhum.

begin;

alter table public.items add column if not exists definition jsonb;

-- Migra as categorias antigas para as qualidades novas.
update public.items set category = 'regular' where category = 'comum';
update public.items set category = 'mitico' where category = 'epico';
update public.items set category = 'exotico' where category = 'lendario';

-- Itens ainda sem definição ficam só com a qualidade (sem atributos afetados).
update public.items
   set definition = jsonb_build_object('quality', category, 'traits', '[]'::jsonb)
 where definition is null;

-- Troca a lista permitida de categorias pelo conjunto novo.
alter table public.items drop constraint if exists items_category_check;
alter table public.items add constraint items_category_check
  check (category in ('regular', 'raro', 'mitico', 'exotico'));

alter table public.items alter column category set default 'regular';

commit;
