-- Beta 5.10: conserta a reação no combate, rebalanceia as curas, faz buffs e debuffs
-- de habilidade somarem e cria os Objetivos (missões).
-- Aplicar depois do 46. Pode rodar mais de uma vez: não apaga objetivo nenhum nem muda
-- a escolha que o mestre já fez nos menus.
--
-- 1. Reação: "function public.combat_reaction_head(uuid) does not exist". A função que diz
--    quem é o próximo da fila de reação faltava no banco. Volta aqui, igual à do patch 39.
-- 2. Cura de habilidade: antes era a mesma conta do dano (até 200 dados pelo Intelecto, sem
--    a redução que o dano sofre), por isso a cura mais simples já curava muito. Agora o
--    tier e o nível da habilidade mandam; o atributo soma um pouco:
--      base do tier (Comum 60, Especial 130, Suprema 300) x (1 + 20% por nível acima do 1)
--      + atributo x 6 + dados de d10 pelo atributo (até 6 dados), x2 no crítico.
--    Inimigo: Elite x1,25 e Chefe x2 (vida maior). Germinação continua +50%.
-- 3. Buff e debuff de habilidade no mesmo atributo somam (−1 e −1 dão −2), até 3 vezes o
--    valor da habilidade. A duração fica a maior. Antes valia só o maior.
-- 4. Objetivos: principal (dourado), secundário (roxo) e particular (azul), com
--    responsáveis ou "todos". O jogador só recebe o que o mestre já revelou, e o particular
--    só chega a quem é responsável. Menu novo, começa desligado.

begin;

do $$ begin
  if to_regclass('public.menus_visiveis') is null then raise exception 'Rode antes o patch 46.'; end if;
  if to_regprocedure('public.combat_weapon_conditions(uuid,uuid,uuid,boolean)') is null then
    raise exception 'Rode antes os patches de combate até o 44.';
  end if;
end $$;

-- ---------- 1. Fila de reação ----------
create or replace function public.combat_sharing_turn(p_battle uuid, p_participant uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from battle_reactions r join battle_sessions s on s.id = r.battle_session_id
    where s.id = p_battle and r.participant_id = p_participant and not r.closed
      and r.round_number = s.round_number and r.turn_index = s.current_turn_index);
$$;

create or replace function public.combat_reaction_head(p_battle uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select r.id from battle_reactions r join battle_sessions s on s.id = r.battle_session_id
   where s.id = p_battle and r.round_number = s.round_number and r.turn_index = s.current_turn_index
     and not r.closed and not (r.basic_used and r.ability_used)
     and r.participant_id is distinct from public.combat_current_participant(p_battle)
     and coalesce((public.combat_participant_base(r.participant_id) ->> 'hp')::int, 0) > 0
     and not public.combat_has_flag(r.participant_id, 'blocksAction')
   order by r.seq limit 1
$$;

-- ---------- 2. Cura ----------
create or replace function public.combat_cura_valor(p_tier text, p_level int, p_attr int, p_enemy_tier text, p_crit boolean)
returns int language plpgsql volatile set search_path = public as $$
declare v numeric;
begin
  v := (case p_tier when 'suprema' then 300 when 'especial' then 130 else 60 end) * (1 + 0.2 * (greatest(1, p_level) - 1))
       + greatest(0, p_attr) * 6 + public.combat_roll_sum(public.combat_pool_size(p_attr), 10);
  v := v * (case p_enemy_tier when 'elite' then 1.25 when 'boss' then 2 else 1 end);
  if p_crit then v := v * 2; end if;
  return round(v)::int;
end;
$$;

-- O trecho é achado pelo sentido, não pela formatação: a função no banco pode ter
-- espaços e quebras de linha diferentes dos arquivos.
do $$
declare
  v_oid oid; v_n int; v_def text; v_pos int; v_rel int; v_tail text;
  c_cura constant text := $a$if v_reaction = 'germinacao' then v_raw := round(v_raw * 1.5); end if;$a$;
  c_cura_nova constant text := $a$v_raw := public.combat_cura_valor(v_tier, v_level, public.combat_effective_attr(p_actor_participant_id, e->>'scaler'), case when v_actor->>'kind' = 'enemy' then v_actor->>'tier' end, coalesce(v_crit, false)); if v_reaction = 'germinacao' then v_raw := round(v_raw * 1.5); end if;$a$;
  -- Onde a habilidade grava o buff/debuff e, logo depois, a regra de quando já existe.
  c_buff_insert constant text := $r$e->>'attribute',\s*\(e->>'amount'\)::int$r$;
  c_maior constant text := $r$greatest\(\s*battle_effects\.amount\s*,\s*excluded\.amount\s*\)$r$;
  c_soma constant text := 'greatest(battle_effects.amount, least(battle_effects.amount + excluded.amount, excluded.amount * 3))';
begin
  select count(*), min(p.oid::text)::oid into v_n, v_oid
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'combat_use_ability';
  if v_n <> 1 then raise exception 'Patch 47: esperava uma função combat_use_ability, achei %. Nada foi alterado.', v_n; end if;
  v_def := replace(pg_get_functiondef(v_oid), chr(13), '');

  if position('combat_cura_valor(' in v_def) = 0 then
    if length(v_def) - length(replace(v_def, c_cura, '')) <> length(c_cura) then
      raise exception 'Patch 47: não reconheci o trecho da cura. Nada foi alterado.';
    end if;
    v_def := replace(v_def, c_cura, c_cura_nova);
  end if;

  if position('least(battle_effects.amount + excluded.amount' in v_def) = 0 then
    v_pos := coalesce(strpos(v_def, substring(v_def from c_buff_insert)), 0);
    if v_pos = 0 then raise exception 'Patch 47: não achei onde a habilidade grava buff e debuff. Nada foi alterado.'; end if;
    v_tail := substr(v_def, v_pos);
    v_rel := coalesce(strpos(v_tail, substring(v_tail from c_maior)), 0);
    -- Tem de ser o "on conflict" desse mesmo insert (fica logo abaixo dele).
    if v_rel = 0 or v_rel > 700 then
      raise exception 'Patch 47: não reconheci o trecho dos buffs. Nada foi alterado.';
    end if;
    v_def := left(v_def, v_pos - 1) || regexp_replace(v_tail, c_maior, c_soma);
  end if;
  execute v_def;
end $$;

-- Funções internas: só o servidor chama.
revoke all on function public.combat_reaction_head(uuid) from public, anon, authenticated;
revoke all on function public.combat_sharing_turn(uuid, uuid) from public, anon, authenticated;
revoke all on function public.combat_cura_valor(text, int, int, text, boolean) from public, anon, authenticated;

-- ---------- 4. Objetivos ----------
create table if not exists public.objetivos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(btrim(titulo)) between 1 and 120),
  descricao text not null default '' check (char_length(descricao) <= 4000),
  tipo text not null default 'secundario' check (tipo in ('principal', 'secundario', 'particular')),
  status text not null default 'ativo' check (status in ('ativo', 'concluido', 'falhou')),
  para_todos boolean not null default false,
  revelado boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.objetivo_responsaveis (
  objetivo_id uuid not null references public.objetivos(id) on delete cascade,
  character_id uuid not null references public.characters(id) on delete cascade,
  primary key (objetivo_id, character_id)
);

-- Só o mestre lê e escreve as tabelas. O jogador lê pela função abaixo, que já filtra.
alter table public.objetivos enable row level security;
alter table public.objetivo_responsaveis enable row level security;
drop policy if exists objetivos_mestre on public.objetivos;
create policy objetivos_mestre on public.objetivos for all to authenticated using (public.is_mestre()) with check (public.is_mestre());
drop policy if exists objetivo_responsaveis_mestre on public.objetivo_responsaveis;
create policy objetivo_responsaveis_mestre on public.objetivo_responsaveis for all to authenticated using (public.is_mestre()) with check (public.is_mestre());
grant select, insert, update, delete on public.objetivos, public.objetivo_responsaveis to authenticated;
revoke all on public.objetivos, public.objetivo_responsaveis from anon;

-- Fichas dos jogadores (sem a do mestre): quem pode ser responsável e o "todos".
create or replace function public.objetivos_elenco()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'portrait_url', c.portrait_url) order by c.name), '[]'::jsonb)
    from characters c join profiles p on p.id = c.user_id
   where auth.uid() is not null and c.status = 'active' and p.role <> 'mestre'
$$;

-- O que esta conta pode ver. Mestre: tudo. Jogador: só o revelado; particular só para os responsáveis.
create or replace function public.objetivos_lista()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', o.id, 'titulo', o.titulo, 'descricao', o.descricao, 'tipo', o.tipo, 'status', o.status,
           'para_todos', o.para_todos, 'revelado', o.revelado, 'updated_at', o.updated_at,
           'responsaveis', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'portrait_url', c.portrait_url) order by c.name)
                                       from objetivo_responsaveis r join characters c on c.id = r.character_id
                                      where r.objetivo_id = o.id), '[]'::jsonb))
           order by case o.status when 'ativo' then 0 else 1 end,
                    case o.tipo when 'principal' then 0 when 'secundario' then 1 else 2 end, o.updated_at desc), '[]'::jsonb)
    from objetivos o
   where auth.uid() is not null
     and (public.is_mestre() or (o.revelado and (o.tipo <> 'particular' or o.para_todos or exists (
           select 1 from objetivo_responsaveis r join characters c on c.id = r.character_id
            where r.objetivo_id = o.id and c.user_id = auth.uid()))))
$$;

revoke all on function public.objetivos_elenco() from public, anon;
revoke all on function public.objetivos_lista() from public, anon;
grant execute on function public.objetivos_elenco() to authenticated;
grant execute on function public.objetivos_lista() to authenticated;

-- Menu novo: começa desligado para os jogadores.
insert into public.menus_visiveis (chave, visivel) values ('objetivos', false) on conflict (chave) do nothing;

commit;
