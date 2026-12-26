-- ============================================================
-- Declínio da Luz — conferência da instalação (só leitura)
-- ============================================================
-- Cole no SQL Editor do Supabase e rode. Devolve uma tabela OK/FALTA
-- para as betas 1.6, 1.7, 1.9, 2.1, 2.2, 2.4 e 2.5. Não altera nada.

with checks (ord, item, ok) as (
  select 1, '1.7 · coluna characters.lore',
         exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'characters' and column_name = 'lore')
  union all
  select 2, '1.7 · coluna items.definition',
         exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'items' and column_name = 'definition')
  union all
  select 3, '1.7 · check items.category (regular/raro/mitico/exotico)',
         exists (select 1 from pg_constraint
                  where conname = 'items_category_check' and pg_get_constraintdef(oid) like '%exotico%')
  union all
  select 4, '1.7 · trigger libera lore para o dono',
         exists (select 1 from pg_proc
                  where proname = 'protect_character_fields' and pg_get_functiondef(oid) like '%''lore''%')
  union all
  select 5, '1.6 · dice_rolls.character_name',
         exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'dice_rolls' and column_name = 'character_name')
  union all
  select 6, '1.6 · dice_rolls.source',
         exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'dice_rolls' and column_name = 'source')
  union all
  select 7, '1.9 · coluna battle_effects.condition_id',
         exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'battle_effects' and column_name = 'condition_id')
  union all
  select 8, '1.9 · colunas pct_hp / per_turn_flat / tick / flags / applied_ticks',
         (select count(*) from information_schema.columns
           where table_schema = 'public' and table_name = 'battle_effects'
             and column_name in ('pct_hp','per_turn_flat','tick','flags','applied_ticks')) = 5
  union all
  select 9, '1.9 · check battle_effects_kind_ok aceita condicao',
         exists (select 1 from pg_constraint
                  where conname = 'battle_effects_kind_ok' and pg_get_constraintdef(oid) like '%condicao%')
  union all
  select 10, '1.9 · índice único por condição (5 colunas)',
         exists (select 1 from pg_indexes
                  where schemaname = 'public' and indexname = 'battle_effects_slot'
                    and indexdef like '%condition_id%')
  union all
  select 11, '1.9 · tabela combat_conditions',
         exists (select 1 from information_schema.tables
                  where table_schema = 'public' and table_name = 'combat_conditions')
  union all
  select 12, '1.9 · catálogo com as 31 condições',
         (select count(*) from public.combat_conditions where kind <> 'particula') >= 31
  union all
  select 13, '1.9 · função combat_condition_tick',
         exists (select 1 from pg_proc where proname = 'combat_condition_tick')
  union all
  select 14, '1.9 · combat_use_ability aplica condições',
         exists (select 1 from pg_proc
                  where proname = 'combat_use_ability' and pg_get_functiondef(oid) like '%combat_conditions%')
  union all
  select 15, '1.9 · combat_next_turn devolve os ticks (patch 16)',
         exists (select 1 from pg_proc
                  where proname = 'combat_next_turn' and pg_get_functiondef(oid) like '%v_ticks%')
  union all
  select 16, '2.1 · catálogo com as 9 partículas',
         (select count(*) from public.combat_conditions where kind = 'particula') = 9
  union all
  select 17, '2.1 · check combat_conditions_kind_check aceita particula',
         exists (select 1 from pg_constraint
                  where conname = 'combat_conditions_kind_check' and pg_get_constraintdef(oid) like '%particula%')
  union all
  select 18, '2.1 · funções combat_particles_add / combat_particles_burst',
         (select count(*) from pg_proc
           where proname in ('combat_particles_add','combat_particles_burst')) = 2
  union all
  select 19, '2.1 · combat_use_ability recebe p_estourar (partículas)',
         exists (select 1 from pg_proc
                  where proname = 'combat_use_ability' and pg_get_functiondef(oid) like '%p_estourar%')
  union all
  select 20, '2.1 · função combat_basic_attack',
         exists (select 1 from pg_proc where proname = 'combat_basic_attack')
  union all
  select 21, '2.2 · battle_effects_amount_ok aceita condições (amount 0)',
         exists (select 1 from pg_constraint
                  where conname = 'battle_effects_amount_ok' and pg_get_constraintdef(oid) like '%condicao%')
  union all
  select 22, '2.2 · ataque básico 1x por turno (sem ability_tier_config)',
         exists (select 1 from pg_proc
                  where proname = 'combat_basic_attack' and pg_get_functiondef(oid) ~ 'já usado neste turno|combat_act_gate')
  union all
  select 23, '2.4 · jogador só move o token na própria vez',
         exists (select 1 from pg_proc
                  where proname = 'vtt_move_token' and pg_get_functiondef(oid) like '%combat_current_participant%')
  union all
  select 24, '2.5 · colunas abilities.icon e items.icon',
         (select count(*) from information_schema.columns
           where table_schema = 'public' and column_name = 'icon' and table_name in ('abilities','items')) = 2
  union all
  select 25, '2.5 · potência x3 no dano das habilidades',
         exists (select 1 from pg_proc
                  where proname = 'combat_use_ability' and pg_get_functiondef(oid) like '%v_cfg_die)) * 3 *%')
  union all
  select 26, '2.6 · limite de 2 ações por turno e só o mestre passa o turno',
         exists (select 1 from pg_trigger where tgname = 'battle_actions_limit')
         and exists (select 1 from pg_proc where proname = 'combat_next_turn' and pg_get_functiondef(oid) like '%Só o mestre passa o turno%')
  union all
  select 27, '2.7 · habilidades em área (alvos extras)',
         exists (select 1 from pg_proc where proname = 'combat_use_ability' and pg_get_functiondef(oid) like '%p_extra_targets%')
  union all
  select 28, '2.8 · invocações (coluna, ataque e efeito no validador)',
         exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'battle_participants' and column_name = 'summoner_participant_id')
         and exists (select 1 from pg_proc where proname = 'combat_summon_attack')
         and exists (select 1 from pg_proc where proname = 'valid_ability_definition' and pg_get_functiondef(oid) like '%invocacao%')
  union all
  select 29, '3.1 · duração contada a cada passe do mestre e troca de turno',
         exists (select 1 from pg_trigger where tgname = 'battle_effects_fresh')
         and exists (select 1 from pg_proc where proname = 'combat_condition_tick_all')
         and exists (select 1 from pg_proc where proname = 'combat_swap_answer')
         and exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'battle_turn_swaps')
  union all
  select 30, '3.1 · controle de grupo, energia, regeneração e fila estável',
         exists (select 1 from pg_proc where proname = 'combat_has_flag')
         and exists (select 1 from pg_trigger where tgname = 'battle_participants_keep_turn')
         and exists (select 1 from pg_trigger where tgname = 'battle_effects_purify')
  union all
  select 31, '3.1 · trilha do combate (tabela e bucket)',
         exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'battle_music_tracks')
         and exists (select 1 from storage.buckets where id = 'trilhas')
  union all
  select 32, '3.3 · Lores do Verso (carimbo e função)',
         exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'characters' and column_name = 'lore_updated_at')
         and exists (select 1 from pg_proc where proname = 'verse_lores')
  union all
  select 33, '4.2 · descrições dos setores do mapa',
         exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'map_sectors')
  union all
  select 34, '4.3 · locais do setor com névoa',
         exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'map_places')
         and exists (select 1 from pg_proc where proname = 'map_places_visible')
  union all
  select 35, '4.5 · perícias com buff',
         exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'characters' and column_name = 'skill_bonuses')
         and (select count(*) from pg_proc where prosrc like '%skill_bonus(%' and proname in ('combat_participant_base','combat_use_ability','combat_next_turn')) >= 3
  union all
  select 36, '4.6 · reações extras',
         exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'battle_reaction_bonus')
         and exists (select 1 from pg_proc where proname = 'combat_use_ability' and prosrc like '%combat_grant_reactions(%')
  union all
  select 37, '4.7 · ação na reação, invocações que somam e troca de turno',
         exists (select 1 from pg_proc where proname = 'combat_swap_block')
         and (select count(*) from pg_proc where prosrc like '%combat_act_gate(%' and proname in ('combat_use_ability','combat_basic_attack')) = 2
  union all
  select 38, '4.8 · fila de reações, PV/PE travados, energia 20% e Métricas',
         exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'combat_metrics')
         and exists (select 1 from pg_proc where proname = 'combat_act_gate' and (prosrc like '%combat_reaction_head(%' or prosrc like '%turno compartilhado%'))
         and exists (select 1 from pg_proc where proname = 'protect_character_fields' and prosrc like '%current_user%')
         and exists (select 1 from pg_proc where proname = 'combat_next_turn' and prosrc like '%* 0.20)%')
  union all
  select 39, '4.9 · revisão do combate: turno compartilhado, controle, condições e invocações',
         exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'battle_effects' and column_name = 'own_turns')
         and exists (select 1 from pg_proc where proname = 'combat_break_free')
         and exists (select 1 from public.combat_conditions where id = 'atordoamento')
         and exists (select 1 from pg_proc where proname = 'combat_act_gate' and prosrc like '%turno compartilhado%')
         and (select count(*) from pg_proc where prosrc like '%combat_hit(%' and proname in ('combat_use_ability','combat_basic_attack','combat_summon_attack')) = 3
  union all
  select 40, '4.9.1 · condições da arma no combate',
         exists (select 1 from pg_proc where proname = 'combat_weapon_conditions')
         and (select count(*) from pg_proc where prosrc like '%combat_weapon_conditions(%' and proname in ('combat_use_ability','combat_basic_attack')) = 2
  union all
  select 41, '5.0 · custo das habilidades (45% / 22,5% / 9%)',
         exists (select 1 from pg_proc where proname = 'combat_use_ability' and prosrc like '%then 0.225 when ''suprema'' then 0.45 else 0.09 end%')
  union all
  select 42, '5.0.1 · reação de uma ação só',
         exists (select 1 from pg_proc where proname = 'combat_act_gate' and prosrc like '%uma ação por reação%')
  union all
  select 43, '5.0.2 · Métricas precisas e retratos no histórico',
         exists (select 1 from pg_proc where proname = 'combat_metric_portraits')
         and exists (select 1 from pg_proc where proname = 'combat_damage_core' and prosrc like '%hp_before%')
         and exists (select 1 from pg_proc where proname = 'combat_tick_owner' and prosrc like '%''source'', v_e.source_participant_id%')
  union all
  select 44, '5.0.3 · Sem esquiva',
         exists (select 1 from pg_proc where proname = 'combat_hit' and prosrc not like '%dodged%')
  union all
  select 45, '5.2 · Declínio do Natal online',
         to_regclass('public.natal_jogos') is not null and to_regclass('public.natal_estados') is not null
         and exists (select 1 from pg_proc where proname = 'natal_comecar')
         and exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'natal_jogos')
  union all
  select 46, '5.8 · Menus visíveis e música iniciada pelo mestre',
         to_regclass('public.menus_visiveis') is not null
         and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'battle_sessions' and column_name = 'music_started_at')
  union all
  select 47, '5.10 · Fila de reação, curas, buffs que somam e Objetivos',
         to_regprocedure('public.combat_reaction_head(uuid)') is not null
         and exists (select 1 from pg_proc where proname = 'combat_use_ability' and prosrc like '%combat_cura_valor(%')
         and to_regclass('public.objetivos') is not null and exists (select 1 from pg_proc where proname = 'objetivos_lista')
  union all
  select 48, '5.11 · Escudo de inimigo e reação por equipe',
         exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'enemy_instances' and column_name = 'shield_current')
         and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'battle_reactions' and column_name = 'bonus')
         and exists (select 1 from pg_proc where proname = 'combat_use_ability' and prosrc like '%combat.elemento%')
         and exists (select 1 from pg_proc where proname = 'combat_damage_core' and prosrc like '%shield_current%')
  union all
  select 49, '5.12 · Ordem dos menus',
         exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'menus_visiveis' and column_name = 'ordem')
  union all
  select 53, '6.5 · Códice dos jogadores',
         exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'codice_registros')
         and exists (select 1 from pg_proc where proname = 'codice_lista')
         and exists (select 1 from storage.buckets where id = 'codice')
  union all
  select 54, '6.6 · Códice: Descobertas e Eventos',
         exists (select 1 from pg_constraint where conname = 'codice_registros_categoria_check' and pg_get_constraintdef(oid) like '%eventos%')
)
select lpad(ord::text, 2, '0') as "#",
       item,
       case when ok then 'OK' else 'FALTA' end as status
  from checks
 order by ord;

-- Amostra do catálogo (confira a olho): os danos contínuos por turno.
select id, kind, pct_hp, flat, turns, max_stacks, tick, attribute, amount
  from public.combat_conditions
 where kind = 'dano_periodico'
 order by pct_hp desc nulls last, id;

-- Amostra do catálogo (confira a olho): as partículas (2.1 — sem dano por turno).
select id, kind, turns, max_stacks, tick, flags
  from public.combat_conditions
 where kind = 'particula'
 order by id;