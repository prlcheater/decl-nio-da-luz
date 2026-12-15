-- ============================================================
-- BETA 3.3 - Lores do Verso
-- ============================================================
-- Aplicar depois do 27. Pode rodar mais de uma vez.
--
-- 1. characters.lore_updated_at: carimbada sozinha quando a lore muda (para o
--    selo "Atualizado" nos cards).
-- 2. verse_lores(): o jogador só lê a própria ficha (RLS); esta função devolve
--    só o necessário das fichas dos jogadores (nome, retrato, elemento e lore)
--    para a aba "Lores do Verso". NPCs (sem dono) ficam de fora.

begin;

alter table public.characters add column if not exists lore_updated_at timestamptz;

create or replace function public.characters_lore_stamp() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(new.lore, '') <> '' then new.lore_updated_at := now(); end if;
  elsif new.lore is distinct from old.lore then
    new.lore_updated_at := now();
  else
    new.lore_updated_at := old.lore_updated_at;
  end if;
  return new;
end;
$$;
drop trigger if exists characters_lore_stamp on public.characters;
create trigger characters_lore_stamp before insert or update on public.characters
  for each row execute function public.characters_lore_stamp();

-- O jogador continua podendo mudar só PV, PE e lore (o carimbo vem junto da lore).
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
  if (to_jsonb(new) - 'hp_current' - 'ep_current' - 'lore' - 'lore_updated_at' - 'updated_at')
     is distinct from
     (to_jsonb(old) - 'hp_current' - 'ep_current' - 'lore' - 'lore_updated_at' - 'updated_at') then
    raise exception 'jogador so altera PV, PE atuais e a lore; o resto da ficha e do mestre';
  end if;
  return new;
end;
$$;

create or replace function public.verse_lores()
returns table (id uuid, name text, title text, portrait_url text, element text, lore text,
               lore_updated_at timestamptz, mine boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.title, c.portrait_url, e.name, c.lore, c.lore_updated_at, c.user_id = auth.uid()
    from characters c
    left join elements e on e.id = c.element_id
   where auth.uid() is not null and c.user_id is not null and c.status = 'active'
   order by c.lore_updated_at desc nulls last, c.name;
$$;
revoke all on function public.verse_lores() from public, anon;
grant execute on function public.verse_lores() to authenticated;

commit;
