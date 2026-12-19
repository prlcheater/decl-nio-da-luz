-- Beta 5.2: Declínio do Natal online (Grinches contra ajudantes do Noel).
-- Patch único do especial. Não depende de nenhum patch de combate nem mexe nele.
-- Pode rodar mais de uma vez: não apaga partida nenhuma.
--
-- Quem decide as regras durante a partida é o aparelho do mestre. O banco guarda quem
-- joga, se a partida está aberta, quem venceu e uma cópia do estado (para o mestre poder
-- recarregar a página). Os movimentos vão pelo Realtime, sem passar por tabela.

begin;

create table if not exists public.natal_jogos (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'jogando' check (status in ('jogando', 'fim')),
  -- [{id: ficha, nome, papel: 'grinch'|'ajudante', controle: usuário ou null (mestre)}]
  jogadores jsonb not null,
  -- {minutos}
  config jsonb not null,
  vencedor text check (vencedor in ('grinch', 'ajudante')),
  created_at timestamptz not null default now()
);
create unique index if not exists natal_um_jogo_por_vez on public.natal_jogos ((true)) where status = 'jogando';

-- Cópia do estado, só para o mestre: fora do Realtime para não gastar mensagens.
create table if not exists public.natal_estados (
  jogo_id uuid primary key references public.natal_jogos(id) on delete cascade,
  estado jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.natal_jogos enable row level security;
alter table public.natal_estados enable row level security;

drop policy if exists natal_jogos_ler on public.natal_jogos;
create policy natal_jogos_ler on public.natal_jogos for select to authenticated using (true);
drop policy if exists natal_jogos_mestre on public.natal_jogos;
create policy natal_jogos_mestre on public.natal_jogos for all to authenticated using (public.is_mestre()) with check (public.is_mestre());
drop policy if exists natal_estados_mestre on public.natal_estados;
create policy natal_estados_mestre on public.natal_estados for all to authenticated using (public.is_mestre()) with check (public.is_mestre());

grant select, insert, update, delete on public.natal_jogos, public.natal_estados to authenticated;
revoke all on public.natal_jogos, public.natal_estados from anon;

-- Abre uma partida nova e fecha a anterior. Nome e dono vêm da ficha, não da tela.
create or replace function public.natal_comecar(p_times jsonb, p_minutos int)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_jogadores jsonb;
  v_id uuid;
begin
  if not coalesce(is_mestre(), false) then raise exception 'Só o mestre começa a partida.'; end if;
  if p_minutos is null or p_minutos not between 1 and 60 then raise exception 'Duração inválida.'; end if;
  if exists (select 1 from jsonb_each_text(p_times) t join characters c on c.id = t.key::uuid where t.value = 'grinch' and c.user_id is null) then
    raise exception 'Só elementalistas podem ser Grinch.';
  end if;
  -- Grinches primeiro; nome desempata, para todos verem a mesma ordem.
  select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.name, 'papel', t.value, 'controle', c.user_id) order by t.value desc, c.name)
    into v_jogadores
    from jsonb_each_text(p_times) t
    join characters c on c.id = t.key::uuid
   where t.value in ('grinch', 'ajudante');
  if not coalesce(v_jogadores @> '[{"papel":"grinch"}]' and v_jogadores @> '[{"papel":"ajudante"}]', false) then
    raise exception 'Escolha pelo menos um Grinch e um ajudante.';
  end if;
  update natal_jogos set status = 'fim' where status = 'jogando';
  insert into natal_jogos (jogadores, config) values (v_jogadores, jsonb_build_object('minutos', p_minutos)) returning id into v_id;
  return v_id;
end $$;

-- Foto atual da ficha de quem está na partida (o jogador não lê a ficha dos outros).
create or replace function public.natal_fotos(p_jogo uuid)
returns table (id uuid, foto text) language sql stable security definer set search_path = public as $$
  select c.id, c.portrait_url
    from natal_jogos j
   cross join jsonb_array_elements(j.jogadores) p
    join characters c on c.id = (p ->> 'id')::uuid
   where j.id = p_jogo and auth.uid() is not null;
$$;

revoke all on function public.natal_comecar(jsonb, int) from public, anon;
revoke all on function public.natal_fotos(uuid) from public, anon;
grant execute on function public.natal_comecar(jsonb, int) to authenticated;
grant execute on function public.natal_fotos(uuid) to authenticated;

-- Avisa os jogadores quando uma partida abre ou fecha.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'natal_jogos') then
    alter publication supabase_realtime add table public.natal_jogos;
  end if;
end $$;

commit;
