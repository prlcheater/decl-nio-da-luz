-- Beta 4.6: efeito "Reações extras" nas habilidades.
-- Aplicar depois do 35. Pode rodar mais de uma vez (não mexe no que o mestre editou).
--
-- Quem usa a habilidade ganha de 1 a 5 reações a mais por rodada, por 1 a 5
-- rodadas, contando a rodada do uso. Usar de novo renova, não soma.
--
-- Se reaplicar 25, 27 ou 30, rode 35 e este de novo depois.

begin;

-- ---------- bônus ativo de cada participante ----------
create table if not exists public.battle_reaction_bonus (
  participant_id uuid primary key references public.battle_participants(id) on delete cascade,
  battle_session_id uuid not null references public.battle_sessions(id) on delete cascade,
  extra int not null check (extra between 1 and 5),
  until_round int not null
);
alter table public.battle_reaction_bonus enable row level security;
drop policy if exists battle_reaction_bonus_read on public.battle_reaction_bonus;
create policy battle_reaction_bonus_read on public.battle_reaction_bonus for select to authenticated using (true);

-- ---------- mais de uma reação por rodada ----------
alter table public.battle_reactions add column if not exists slot int not null default 1;
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.battle_reactions'::regclass and contype = 'u' and array_length(conkey, 1) = 3 loop
    execute format('alter table public.battle_reactions drop constraint %I', c.conname);
  end loop;
end $$;
create unique index if not exists battle_reactions_slot_key
  on public.battle_reactions (battle_session_id, participant_id, round_number, slot);

create or replace function public.combat_react(p_participant uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_battle battle_sessions;
  v_part battle_participants;
  v_used int;
  v_total int;
begin
  -- Trava o participante: dois cliques juntos não passam do limite.
  select * into v_part from battle_participants where id = p_participant for update;
  if v_part.id is null then raise exception 'Participante não está no combate.'; end if;
  select * into v_battle from battle_sessions where id = v_part.battle_session_id and status = 'active';
  if v_battle.id is null then raise exception 'Combate não está ativo.'; end if;
  if not public.combat_controls(p_participant) then raise exception 'Você não controla este personagem.'; end if;
  if coalesce((public.combat_participant_base(p_participant) ->> 'hp')::int, 1) <= 0 then
    raise exception 'Quem caiu não reage.';
  end if;
  if public.combat_has_flag(p_participant, 'blocksAction') then
    raise exception 'Incapacitado: não pode reagir até o efeito acabar.';
  end if;
  v_total := 1 + coalesce((select extra from battle_reaction_bonus
                            where participant_id = p_participant and until_round >= v_battle.round_number), 0);
  select count(*) into v_used from battle_reactions
   where battle_session_id = v_battle.id and participant_id = p_participant and round_number = v_battle.round_number;
  if v_used >= v_total then
    raise exception '%', case when v_total = 1 then 'Reação já usada nesta rodada.' else 'Todas as reações desta rodada já foram usadas.' end;
  end if;
  insert into battle_reactions(battle_session_id, participant_id, round_number, slot)
    values (v_battle.id, p_participant, v_battle.round_number, v_used + 1);
  return jsonb_build_object('participant', p_participant, 'name', v_part.name, 'round', v_battle.round_number,
    'used', v_used + 1, 'total', v_total);
end;
$$;
revoke all on function public.combat_react(uuid) from public, anon;
grant execute on function public.combat_react(uuid) to authenticated;

-- ---------- concede o bônus ----------
create or replace function public.combat_grant_reactions(p_battle uuid, p_participant uuid, p_extra int, p_rounds int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_round int;
begin
  select round_number into v_round from battle_sessions where id = p_battle;
  insert into battle_reaction_bonus as b (participant_id, battle_session_id, extra, until_round)
    values (p_participant, p_battle, p_extra, v_round + p_rounds - 1)
  on conflict (participant_id) do update
    set extra = case when b.until_round >= v_round then greatest(b.extra, excluded.extra) else excluded.extra end,
        until_round = greatest(b.until_round, excluded.until_round);
  return jsonb_build_object('kind','reacoes','target',p_participant,
    'target_name',(select name from battle_participants where id = p_participant),'amount',p_extra,'duration',p_rounds);
end;
$$;
revoke all on function public.combat_grant_reactions(uuid,uuid,int,int) from public, anon, authenticated;

-- ---------- efeito novo nas habilidades ----------
-- Só os trechos abaixo mudam; o resto de cada função fica como está instalado.
do $$
declare
  r record; v_oid oid; v_def text;
begin
  for r in select * from (values
    (1, 'valid_ability_definition', $a$'movimento','invocacao','energia']$a$, $b$'movimento','invocacao','energia','reacoes']$b$),
    (2, 'valid_ability_definition', $a$elsif k in ('movimento','invocacao') then$a$, $b$elsif k in ('movimento','invocacao','reacoes') then$b$),
    (3, 'valid_ability_definition', $a$elsif e->'attribute' <> 'null'::jsonb or e->'amount' <> 'null'::jsonb then return false;$a$,
      $b$elsif k = 'reacoes' then
      if e->'attribute' <> 'null'::jsonb or e->'element' <> 'null'::jsonb
        or jsonb_typeof(e->'amount') <> 'number' or jsonb_typeof(e->'duration') <> 'number' then return false; end if;
      if (e->>'amount')::numeric <> trunc((e->>'amount')::numeric) or (e->>'amount')::numeric not between 1 and 5
        or (e->>'duration')::numeric > 5 then return false; end if;
    elsif e->'attribute' <> 'null'::jsonb or e->'amount' <> 'null'::jsonb then return false;$b$),
    (4, 'valid_ability_definition', $a$'controle','preparacao','invocacao');$a$, $b$'controle','preparacao','invocacao','reacoes');$b$),
    (5, 'combat_ability_supported', $a$'purificacao','energia')$a$, $b$'purificacao','energia','reacoes')$b$),
    (6, 'combat_use_ability', $a$elsif e->>'kind' = 'invocacao' then$a$,
      $b$elsif e->>'kind' = 'reacoes' then
        v_item := public.combat_grant_reactions(v_battle.id, v_recipient, (e->>'amount')::int, (e->>'duration')::int);

      elsif e->>'kind' = 'invocacao' then$b$)
  ) t(ord, fn, de, para) order by ord loop
    select count(*), min(p.oid::text)::oid into strict r.ord, v_oid
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = r.fn;
    if r.ord <> 1 then raise exception 'Patch 36: esperava uma função %, achei %. Nada foi alterado.', r.fn, r.ord; end if;
    v_def := pg_get_functiondef(v_oid);
    continue when position(r.para in replace(v_def, chr(13), '')) > 0;
    if length(v_def) - length(replace(v_def, r.de, '')) <> length(r.de) then
      raise exception 'Patch 36: não reconheci um trecho de %. Nada foi alterado.', r.fn;
    end if;
    execute replace(v_def, r.de, r.para);
  end loop;
end $$;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'battle_reaction_bonus') then
    alter publication supabase_realtime add table public.battle_reaction_bonus;
  end if;
end $$;

commit;
