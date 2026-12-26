# Scripts do banco — ordem de execução

Execute **na ordem numérica**. Cada arquivo é autocontido e os patches/seed podem
rodar mais de uma vez (idempotentes). Só o `01_schema.sql` exige banco vazio.

| # | Arquivo | O que faz | Rodar quando |
|---|---|---|---|
| — | `00_LEIA-ME.md` | Este índice | — |
| 01 | `01_schema.sql` | Tabelas, RLS e funções base | **Só em banco vazio** |
| 02 | `02_seguranca-e-combate.sql` | Correções de segurança e de combate | Reaplicável |
| 03 | `03_fichas-mestre-npcs.sql` | Ficha pessoal do mestre e NPCs sem login | Reaplicável |
| 04 | `04_habilidades-estruturadas.sql` | Criador estruturado de habilidades (coluna `definition` + validador) | Reaplicável |
| 05 | `05_combate-servidor.sql` | Buffs/debuffs/barreira, execução no servidor e log idempotente | Reaplicável |
| 06 | `06_elementos-e-reacoes.sql` | Marcas elementais e o primeiro lote de reações | Reaplicável |
| 07 | `07_seed.sql` | Classes e elementos fixos | Reaplicável |
| 08 | `08_beta-1.3-estados.sql` | *(previsto)* Estados/condições — Beta 1.3 | Nova |
| 09 | `09_beta-1.4-vtt.sql` | Mapa, tokens e desenho — Beta 1.4 (VTT) | Reaplicável |
| 10 | `10_beta-1.4-mapa-storage.sql` | Bucket de Storage dos mapas (upload 16:9) | Reaplicável |
| 11 | `11_beta-1.5-central-de-dados.sql` | Histórico de rolagens (Central de Dados) | Reaplicável |
| 12 | `12_beta-1.6-dados-origem.sql` | Autor = ficha e origem (jogador/NPC/inimigo) | Reaplicável |
| 13 | `13_beta-1.7-lore.sql` | Lore da ficha (coluna nova + dono pode editar) | Reaplicável |
| 14 | `14_beta-1.7-itens.sql` | Itens: qualidade (degrau de bônus) + atributos afetados | Reaplicável |
| 15 | `15_beta-1.9-condicoes.sql` | Condições de dano contínuo no combate (tick no turno do alvo) | Reaplicável |
| 16 | `16_beta-1.9-tick-vtt.sql` | O turno devolve os ticks (números flutuantes do dano contínuo no VTT) | Reaplicável |
| 17 | `17_beta-2.1-particulas.sql` | Partículas (acúmulos) + estouro + ataque básico — Beta 2.1 | Reaplicável |
| 18 | `18_beta-2.2-correcoes-combate.sql` | Conserta condições/partículas (constraint), estouro no resultado, ataque básico 1x por turno — Beta 2.2 | Reaplicável |
| 19 | `19_beta-2.4-mover-na-vez.sql` | Jogador só move o próprio token na própria vez (mestre move sempre) — Beta 2.4 | Reaplicável |
| 20 | `20_beta-2.5-dano-e-icones.sql` | Potência x3 (dano/cura/escudo), básico a 60% da comum e ícones de habilidade/item — Beta 2.5 | Reaplicável |
| 21 | `21_beta-2.6-turno-do-mestre.sql` | Até 2 ações por turno (básico conta) e só o mestre passa o turno — Beta 2.6 | Reaplicável |
| 22 | `22_beta-2.7-area.sql` | Habilidades em área: `combat_use_ability` aceita alvos extras (valor cheio em cada) — Beta 2.7 | Reaplicável |
| 23 | `23_beta-2.8-invocacoes.sql` | Invocações: efeito, participante fora da fila e ataque padrão — Beta 2.8 | Reaplicável |
| 24 | `24_beta-3.1-turno-global-e-troca.sql` | Duração de efeitos, condições e invocações conta a cada passe do mestre (em todos); troca de turno com aceite — Beta 3.1 | Reaplicável |
| 25 | `25_beta-3.1-controle-energia-e-fila.sql` | Controle de grupo (incapacitado, preso, silenciado), purificação, efeito Energia, inimigo sem PE, suprema a cada 2 rodadas, regeneração por rodada, durações x2 (dano por turno / 2), caídos fora da fila e fila estável — Beta 3.1 | Reaplicável |
| 26 | `26_beta-3.1-musica.sql` | Trilha do combate: tabela `battle_music_tracks` e bucket `trilhas` (Storage) — Beta 3.1 | Reaplicável |
| 27 | `27_beta-3.2-lexus.sql` | Aura vira Lexus (fichas, habilidades, itens e combate) — Beta 3.2 | Reaplicável |
| 28 | `28_beta-3.3-lores-do-verso.sql` | Lores do Verso: carimbo `lore_updated_at` e `verse_lores()` (lore das fichas dos jogadores para todos) — Beta 3.3 | Reaplicável |
| 29 | `29_beta-3.4-cinematicas.sql` | Cinemáticas: tabela `cinematics` (oculta → ao vivo → revelada), só o mestre cria e revela — Beta 3.4 | Reaplicável |
| 30 | `30_beta-3.5-vtt-reacao-invocacoes-desenho.sql` | VTT: reação 1x por rodada (`battle_reactions` + `combat_react`), turno provisório das invocações (`summon_phase`) , repetir habilidade/básico, 5 ações por turno e reações novas (Lexus reage com todos) — Beta 3.5 | Reaplicável |
| 31 | `31_beta-3.5-skill-cutin.sql` | Skill Cut-in: galeria `characters.cutin_images` e a arte escolhida `ult_image_url`, que sobe no VTT nas Supremas — Beta 3.5 | Reaplicável |
| 32 | `32_beta-3.6-skill-cutin-inimigos.sql` | Skill Cut-in para inimigos: `enemies.cutin_images` e `enemies.ult_image_url` — Beta 3.6 | Reaplicável |
| 33 | `33_beta-4.2-setores-do-mapa.sql` | Descrições dos setores do mapa (Navegador): tabela `map_sectors` com texto e autor, só o mestre edita — Beta 4.2 | Reaplicável |
| 34 | `34_beta-4.3-locais-do-setor.sql` | Locais dentro de um setor, com névoa: tabela `map_places` (só o mestre) e `map_places_visible()`, que entrega ao jogador só o que ele descobriu — Beta 4.3 | Reaplicável |
| 35 | `35_beta-4.5-pericias-com-buff.sql` | Perícias com buff: `skills_passive.definition`, soma em `characters.skill_bonuses` (trigger) e efeito no combate e no PV/PE máximo — Beta 4.5 | Reaplicável. Rodar de novo se reaplicar 23, 24, 25 ou 30 |
| 36 | `36_beta-4.6-reacoes-extras.sql` | Efeito "Reações extras" nas habilidades: `battle_reaction_bonus`, várias reações por rodada em `combat_react` — Beta 4.6 | Reaplicável. Rodar de novo (depois do 35) se reaplicar 25, 27 ou 30 |
| 37 | `37_beta-4.7-reacao-com-acao-e-trocas.sql` | Ação na reação (1 básico + 1 habilidade, sem Suprema), invocações que somam até 6, troca de turno fora da vez e correção das condições que baixam atributo — Beta 4.7 | Reaplicável. Rodar de novo (depois de 35 e 36) se reaplicar 23, 24, 25, 30 ou 36 |
| 38 | `38_beta-4.8-fila-metricas-energia.sql` | Fila de reações por ordem de clique, PV/PE travados para o jogador, 20% de energia por rodada e histórico de combates (`combat_metrics`) — Beta 4.8 | Reaplicável. Rodar de novo se reaplicar 13, 25, 28, 30, 36 ou 37 |
| 39 | `39_beta-4.9-revisao-do-combate.sql` | Reação como turno compartilhado em fila, só petrificação, congelamento e atordoamento tiram a ação, fim do espasmo, "tentar se soltar", condições contadas em turnos do alvo, esquiva por Agilidade, limites de ponto vital e Suprema por rodada, invocações sem sobrepor — Beta 4.9 | Reaplicável. Exige o 38. Rodar de novo no fim se reaplicar qualquer patch de 15 a 38 |
| 40 | `40_beta-4.9.1-condicoes-da-arma.sql` | Condições escolhidas na arma valem no ataque básico e em habilidade de dano — Beta 4.9.1 | Reaplicável. Exige o 39. Rodar de novo depois do 39 se reaplicar qualquer patch de 15 a 38 |
| 41 | `41_beta-5.0-custo-das-habilidades.sql` | Custo das habilidades: Suprema 45%, Especial 22,5%, Comum 9% do PE — Beta 5.0 | Reaplicável. Exige o 40. Rodar de novo no fim se reaplicar qualquer patch de 15 a 38 |
| 42 | `42_beta-5.0.1-reacao-de-uma-acao.sql` | Cada reação vale uma ação (básico ou habilidade) e termina sozinha — Beta 5.0.1 | Reaplicável. Exige o 41. Rodar de novo no fim se reaplicar qualquer patch de 15 a 39 |
| 43 | `43_beta-5.0.2-metricas.sql` | Log com autor do dano por turno, escudo e vida real; retratos no histórico das Métricas — Beta 5.0.2 | Reaplicável. Exige o 42. Rodar de novo no fim se reaplicar qualquer patch de 15 a 39 |
| 44 | `44_beta-5.0.3-sem-esquiva.sql` | Remove a esquiva por Agilidade que veio no 39 — Beta 5.0.3 | Reaplicável. Exige o 43. Rodar de novo no fim se reaplicar o 39 |
| 45 | `45_beta-5.2-declinio-do-natal.sql` | Declínio do Natal online: `natal_jogos`, `natal_estados`, `natal_comecar` e `natal_fotos` — Beta 5.2 | Reaplicável. Não depende dos patches de combate |
| 46 | `46_beta-5.8-menus-e-musica.sql` | Menus que os jogadores veem (`menus_visiveis`) e música do combate iniciada pelo mestre (`battle_sessions.music_started_at`) — Beta 5.8 | Reaplicável. Não desfaz a escolha do mestre |
| 47 | `47_beta-5.10-reacoes-curas-e-objetivos.sql` | Conserta a fila de reação (`combat_reaction_head`), cura pelo tier e nível da habilidade, buff e debuff de habilidade que somam e Objetivos (`objetivos`) — Beta 5.10 | Reaplicável. Não apaga objetivos |
| 48 | `48_beta-5.11-escudos-e-reacao-da-equipe.sql` | Escudo de inimigo elemental ou de energia (`enemies.shield_*`, `enemy_instances.shield_current`) e reação por equipe (metade do lado por rodada, descanso de uma rodada, 5% da energia) — Beta 5.11 | Reaplicável. Não mexe no escudo já configurado |
| 49 | `49_beta-5.12-ordem-dos-menus.sql` | Ordem dos blocos do menu escolhida pelo mestre (`menus_visiveis.ordem`), a mesma para os jogadores — Beta 5.12 | Reaplicável. Não mexe na ordem já escolhida |
| 53 | `53_beta-6.5-codice.sql` | Códice dos jogadores: registros de personagens do mundo, inimigos por raça e locais, revelados pelo mestre; imagens no bucket privado `codice` — Beta 6.5 | Reaplicável. Não mexe em registro nem imagem já criados |
| 54 | `54_beta-6.6-codice-descobertas-e-eventos.sql` | Códice: categorias Descobertas e Eventos (o grupo guarda o tipo e a era) — Beta 6.6 | Reaplicável. Não mexe em registro já criado |
| — | `99_verificar-instalacao.sql` | Conferência da instalação (só leitura): devolve OK/FALTA por beta | — |

## Banco novo

`01` → `02` → `03` → `04` → `05` → `06` → `07`.

## Banco que já está em uso

Aplicado até `07` (Beta 1.4: `09` e `10`; Beta 1.5: `11`; Beta 1.6: `12`; Beta 1.7: `13` e `14`; Beta 1.9: `15` e `16`; Beta 2.1: `17`; Beta 2.2: `18`), normalmente **não rode nada de novo**. Cada beta nova traz
um patch novo (ex.: `08_beta-1.3-estados.sql`) e, nesse caso, **rode só o patch novo**.

> Não reaplique `05_combate-servidor.sql` depois do `06_elementos-e-reacoes.sql`:
> o `05` recolocaria versões antigas das funções de combate que o `06` já substituiu.

Ordem de referência histórica (nomes antigos): `schema.sql`, `patch-2026-11-04-*`,
`patch-2026-11-07-*`, `patch-2026-11-08-*`, `patch-2026-11-09-*`, `patch-2026-11-10-*`, `seed.sql`.
