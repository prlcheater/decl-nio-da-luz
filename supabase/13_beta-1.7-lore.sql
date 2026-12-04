-- ============================================================
-- BETA 1.7 - Lore da ficha
-- ============================================================
-- Aplicar depois de 12. Pode rodar mais de uma vez.

begin;

alter table public.characters add column if not exists lore text;

-- O dono da ficha passa a poder editar a lore (alem de PV/PE atuais).
create or replace function public.protect_character_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or is_mestre() then
    return new;
  end if;
  if (to_jsonb(new) - 'hp_current' - 'ep_current' - 'lore' - 'updated_at')
     is distinct from
     (to_jsonb(old) - 'hp_current' - 'ep_current' - 'lore' - 'updated_at') then
    raise exception 'jogador so altera PV, PE atuais e a lore; o resto da ficha e do mestre';
  end if;
  return new;
end;
$$;

commit;
