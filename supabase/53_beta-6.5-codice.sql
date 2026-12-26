-- Beta 6.5: Códice dos jogadores. Registros do universo (personagens do mundo, inimigos por raça,
-- locais) que o mestre escreve e revela. O jogador só recebe o conteúdo dos revelados: dos outros
-- vem só que existem (aparecem como "não descoberto"). Imagens num bucket privado com a mesma regra.
-- Pode rodar mais de uma vez. Não mexe em registro nem imagem já criados.
begin;

create table if not exists public.codice_registros (
  id uuid primary key default gen_random_uuid(),
  categoria text not null check (categoria in ('personagens', 'inimigos', 'locais')),
  grupo text not null default '',
  titulo text not null default '',
  subtitulo text not null default '',
  texto text not null default '',
  imagem text,
  ordem integer not null default 0,
  revelado boolean not null default false,
  revelado_em timestamptz,
  criado_em timestamptz not null default now()
);

alter table public.codice_registros enable row level security;
grant select, insert, update, delete on public.codice_registros to authenticated;
drop policy if exists codice_registros_mestre on public.codice_registros;
create policy codice_registros_mestre on public.codice_registros for all to authenticated
  using (public.is_mestre()) with check (public.is_mestre());

-- Ao revelar, guarda quando (os jogadores veem "Novo" por 2 dias). Ao esconder, limpa.
create or replace function public.codice_marca_revelado()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.revelado and (tg_op = 'INSERT' or not old.revelado) then new.revelado_em := now();
  elsif not new.revelado then new.revelado_em := null;
  end if;
  return new;
end $$;
drop trigger if exists codice_marca_revelado on public.codice_registros;
create trigger codice_marca_revelado before insert or update of revelado on public.codice_registros
  for each row execute function public.codice_marca_revelado();

-- Lista para a tela. Mestre recebe tudo. Jogador: conteúdo só dos revelados; o nome da raça
-- (grupo) só aparece depois que algum registro dela foi revelado.
create or replace function public.codice_lista()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'categoria', r.categoria, 'ordem', r.ordem, 'revelado', r.revelado, 'revelado_em', r.revelado_em,
      'grupo', case when m.mestre or exists (select 1 from codice_registros g where g.categoria = r.categoria and g.grupo = r.grupo and g.revelado) then r.grupo end,
      'titulo', case when m.mestre or r.revelado then r.titulo end,
      'subtitulo', case when m.mestre or r.revelado then r.subtitulo end,
      'texto', case when m.mestre or r.revelado then r.texto end,
      'imagem', case when m.mestre or r.revelado then r.imagem end
    ) order by r.ordem, r.criado_em), '[]'::jsonb)
    from codice_registros r, (select public.is_mestre() as mestre) m
   where auth.uid() is not null
$$;
revoke all on function public.codice_lista() from public, anon;
grant execute on function public.codice_lista() to authenticated;

-- Imagens: o jogador só consegue o link da imagem de um registro revelado. A conferência roda
-- como dono da tabela, porque o jogador não lê codice_registros direto.
create or replace function public.codice_imagem_visivel(p_nome text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from codice_registros r where r.imagem = p_nome and r.revelado)
$$;
revoke all on function public.codice_imagem_visivel(text) from public, anon;
grant execute on function public.codice_imagem_visivel(text) to authenticated;

insert into storage.buckets (id, name, public) values ('codice', 'codice', false) on conflict (id) do nothing;
drop policy if exists codice_imagens_ler on storage.objects;
create policy codice_imagens_ler on storage.objects for select to authenticated using (
  bucket_id = 'codice' and (public.is_mestre() or public.codice_imagem_visivel(storage.objects.name)));
drop policy if exists codice_imagens_enviar on storage.objects;
create policy codice_imagens_enviar on storage.objects for insert to authenticated with check (bucket_id = 'codice' and public.is_mestre());
drop policy if exists codice_imagens_trocar on storage.objects;
create policy codice_imagens_trocar on storage.objects for update to authenticated using (bucket_id = 'codice' and public.is_mestre());
drop policy if exists codice_imagens_apagar on storage.objects;
create policy codice_imagens_apagar on storage.objects for delete to authenticated using (bucket_id = 'codice' and public.is_mestre());

commit;
