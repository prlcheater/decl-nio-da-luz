-- ============================================================
-- BETA 3.5 - Skill Cut-in (estilo Grand Chase)
-- ============================================================
-- Aplicar depois do 30. Pode rodar mais de uma vez.
-- Cada ficha guarda uma galeria de artes de Skill Cut-in (cutin_images) e a
-- escolhida (ult_image_url), que sobe no VTT em todas as Supremas do personagem.
-- Só o mestre envia (protect_character_fields já barra o jogador).

begin;

alter table public.characters add column if not exists ult_image_url text;
alter table public.characters add column if not exists cutin_images jsonb not null default '[]'::jsonb;

commit;
