-- ============================================================
-- BETA 3.6 - Skill Cut-in para inimigos
-- ============================================================
-- Aplicar depois do 31. Pode rodar mais de uma vez.
-- Mesma galeria das fichas (31): cutin_images + a arte escolhida (ult_image_url),
-- que sobe no VTT quando o inimigo usa uma Suprema. NPCs são fichas (characters)
-- e já usam o 31. A tabela enemies só é editada pelo mestre.

begin;

alter table public.enemies add column if not exists ult_image_url text;
alter table public.enemies add column if not exists cutin_images jsonb not null default '[]'::jsonb;

commit;
