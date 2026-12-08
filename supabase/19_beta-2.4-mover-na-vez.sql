-- ============================================================
-- BETA 2.4 - Mover token só na própria vez
-- ============================================================
-- Aplicar depois do 18. Pode rodar mais de uma vez.
--
-- 1. vtt_move_token: o mestre move qualquer token a qualquer hora; o jogador só
--    move o próprio token, no próprio turno e com o combate ativo.
-- 2. battle_tokens: escrita direta na tabela fica só com o mestre (antes o dono
--    podia atualizar a linha sem passar pela função e pular a regra do turno).

begin;

create or replace function public.vtt_move_token(p_token_id uuid, p_x double precision, p_y double precision)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_participant uuid;
  v_battle uuid;
begin
  select t.participant_id, t.battle_session_id into v_participant, v_battle
    from battle_tokens t where t.id = p_token_id;
  if v_participant is null then raise exception 'Token inexistente.'; end if;

  if not coalesce(is_mestre(), false) then
    if not exists (
      select 1 from battle_participants p join characters c on c.id = p.character_id
       where p.id = v_participant and c.user_id = auth.uid()
    ) then raise exception 'Sem permissão para mover este token.'; end if;
    if not exists (select 1 from battle_sessions s where s.id = v_battle and s.status = 'active') then
      raise exception 'O combate não está ativo.';
    end if;
    if public.combat_current_participant(v_battle) is distinct from v_participant then
      raise exception 'Só dá para mover o personagem na sua vez.';
    end if;
  end if;

  update battle_tokens
     set x = least(1, greatest(0, p_x)), y = least(1, greatest(0, p_y))
   where id = p_token_id;
end;
$$;

revoke all on function public.vtt_move_token(uuid, double precision, double precision) from public, anon;
grant execute on function public.vtt_move_token(uuid, double precision, double precision) to authenticated;

drop policy if exists battle_tokens_write on public.battle_tokens;
create policy battle_tokens_write on public.battle_tokens for all
  using (is_mestre()) with check (is_mestre());

commit;
