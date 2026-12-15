# Roadmap — Declínio da Luz

## Prioridade atual — Beta 2.1 (partículas) e o motor dos estados

**Concluído até a 1.8** (histórico completo em [MEMORIA.md](MEMORIA.md)): 1.2 fundação e confiabilidade · 1.3 catálogo de condições (pronto, ainda desligado) · 1.4 VTT (mapa, tokens, turnos e leque de habilidades) · 1.5 Central de Dados e overlay de rolagem · 1.6 acessibilidade e autoria por ficha · 1.7 higiene, Home 2x, aba Lore e itens por qualidade · 1.8 **fundo Topography** (sai o Three.js do projeto) e limpeza de tela.

**Feito na 1.9:** catálogo com **31 condições**, aba condicional por elemento no criador de habilidade e no item, arma com elemento (marca no golpe), % do dano contínuo escalando pela qualidade/tier e o patch `15_beta-1.9-condicoes.sql` (aplicação em `combat_use_ability` + tick no início/fim do turno do alvo em `combat_next_turn`).

**Feito na 2.1 (partículas):** Home com ícones em gradiente e o Aura restrito explicado (cadeado + "i"); VTT sem a instrução e sem o botão de pré-visualização, sem o fundo Topography, com a seta roxa do turno e os controles de traço junto do HUD aliado; **tela cheia para o jogador** (a página é o palco, sem rodada/turno, mapa "contido" sem cortar); e as **Partículas** — aplicadas por arma (só com elemento, marcada) e por habilidade, "Executar Partículas de {elemento}" no leque, **ataque básico** de 0 PE e contador no token. Patch `17_beta-2.1-particulas.sql`.

**Feito na 2.2 (correções):** constraint que barrava toda condição/partícula, estouro fora do resultado, ataque básico quebrado (front + tabela inexistente) e agora 1x por turno, VTT com PV e números flutuantes em tempo real para todos, desempate de iniciativa igual ao servidor, Home sem `motion` e favicon de 6 kB. Patch `18_beta-2.2-correcoes-combate.sql`, testado com a cadeia inteira em `tests/combat-sql-2.2.mjs`.

**Feito na 2.3 e 2.4 (mesa):** VTT pensado para o celular na horizontal, movimento ao vivo, **fila de turnos** e tela reorganizada no estilo Star Rail, **resumo do combate com MVP** e token movido só na própria vez (patch `19_beta-2.4-mover-na-vez.sql`). Ideias seguintes, incluindo a **Quebra por fraqueza com escudos elementais**, em [PROXIMOS-PASSOS.md](PROXIMOS-PASSOS.md).

**Feito na 3.3:** Área do Player (menu com mesa, ficha e Lores do Verso), Lores do Verso em carrossel com selo "Atualizado", mapa do VTT até 4K e Voltar na preparação da mesa. Patch `28_beta-3.3-lores-do-verso.sql`.

**Feito na 3.1:** duração de efeitos, condições e invocações conta a cada passe do mestre, em todos; troca de turno com pedido e aceite; anel único azul/vermelho no token; mira do alvo na cor do anel e mira branca giratória na vez; dados mais rápidos; controle de grupo (incapacitado, preso, silenciado) e purificação; efeito Energia; inimigo sem PE; suprema a cada 2 rodadas; regeneração por rodada; caídos fora da fila; jogador offline some e volta no lugar; trilha sonora do combate. Patches `24`, `25` e `26`.

**Feito na 2.9:** VTT no padrão HUD (botões retos, grade no palco, escolha de personagens em moldura), seta da vez reta e branca com glow, glow leve na vez, mira animada no alvo, avisos de cura/escudo/buff embaixo do token, card de ação horizontal (preto 50%) ao lado do grupo com todas as habilidades e aliados numa linha só. Correção: habilidades ofensivas de inimigo miram elementalistas.

**Feito na 2.8:** invocações. Novo efeito "Invocação" no criador (nome e duração; quantidade pela qualidade + nível); a unidade vira um participante fora da fila de turnos, com token no VTT ao lado do invocador e ícone padrão por nível (`GiRobotHelmet` Comum, `GiMechaHead` Especial, `GiCyborgFace` Suprema). Um ataque padrão por turno; o resto é narrativa do mestre. Patch `23_beta-2.8-invocacoes.sql`.

**Feito na 2.7:** habilidades em área (pequena, média, grande ou mapa todo; círculo no VTT; valor cheio em cada alvo), card único do teste de traço, vida/energia na ficha do inimigo e no card do mestre. Patch `22_beta-2.7-area.sql`.

**Feito na 2.6:** token limpo; partículas, marcas e efeitos nos cards (efeitos só para o mestre, quem aplicou e o dono do alvo); avisos flutuantes de reação (gradiente do 1º elemento), escudo, buff, debuff e condição; até 2 ações por turno e só o mestre passa o turno. Patch `21_beta-2.6-turno-do-mestre.sql`.

**Feito na 2.5:** dano rebalanceado (potência x3, básico a 60%) e habilidades e itens com ícone de RPG no gradiente do elemento, edição pelo mestre e etiquetas de efeito. Patch `20_beta-2.5-dano-e-icones.sql`.

**Próximo passo:** aplicar os patches `16`, `17`, `18`, `19` e `20` no Supabase (nesta ordem), rodar o `99_verificar-instalacao.sql` e testar em mesa. Dívida técnica conhecida: fórmula do PV máximo repetida no SQL e no TS (centralizar numa função SQL), `MinhaFicha.tsx` grande demais, React Router 6 → 7 (vulnerabilidade no site) e Vite 5 → atual. Depois, o motor ganha o que o catálogo já descreve mas ainda não executa: **fragilidade** (+10% de dano recebido), **enfraquecimento** (−2 causado), **brasa/maldição** (impedem cura), **julgamento** (fura barreira), **drenagem** (devolve metade), a **detonação** (consumir acúmulos de uma vez) e os estados de controle (**congelado/espasmo/petrificação** impedindo a ação). Fase 5 (reações) em seguida.

Publicação: cada beta entra por branch de teste, commitada por rodada; só depois vai à `main` (deploy automático na Vercel). Patches SQL novos são aplicados manualmente no Supabase, na numeração indicada em `supabase/00_LEIA-ME.md`.

As notas de rodada antigas (Beta 1.0, Beta 1.1 e fichas de mestre) foram consolidadas aqui e no `MEMORIA.md`; o texto original permanece no histórico do Git.

O que vamos fazer, em que ordem e com quais ferramentas. O que já existe e as regras valendo estão em [MEMORIA.md](MEMORIA.md).

**Atenção:** push na `main` vai ao ar na hora. Mudanças de regra e de banco passam por branch/teste antes. Patches SQL precisam ser executados manualmente no Supabase.

Legenda: `[ ]` a fazer · `[~]` em andamento · `[x]` feito · **(Paulo)** depende de decisão do Paulo.

---

## Visão em uma linha

Primeiro tornar o que existe **confiável e coerente** (regras, combate atômico, testes); depois **legível** (UX do modo simples, mobile); só então **mais profundo** (estados → reações → combos → cooperação) e, por fim, **mais amplo** (Livro completo, arena).

---

## Fase 0 — Fundação técnica (rápido, sem mudar regra)

Objetivo: poder mudar o motor com segurança.

- [ ] Restaurar lint: criar `eslint.config.js` com `typescript-eslint` + `eslint-plugin-react-hooks`.
- [ ] Testes do `diceEngine.ts` com **Vitest**: limites de dados, arredondamento, crítico, ponto vital, mitigação, extremos de traço.
- [ ] RNG injetável no motor (hoje usa `Math.random`) para testes e simulações reproduzíveis.
- [ ] Limitar quantidade de dados na rolagem livre (evita travar a página).
- [ ] Code splitting por rota (`React.lazy`) para reduzir o bundle de 1,3 MB.
- [ ] `npm audit` e atualização de dependências.
- [ ] Corrigir referências quebradas em comentários (`roadmap-sistema-rpg.md`, `docs/CONTEXTO-PROJETO.md`).

## Fase 1 — Regras oficiais (Paulo)

Objetivo: manual, Codex e código dizem a mesma coisa.

- [ ] Inventário: regra do manual × regra implementada × motivo da adaptação.
- [ ] Simulador de números (script com o motor + RNG semeado): dano médio, variância, duração esperada de encontros por nível.
- [ ] Centralizar parâmetros (tiers, custos, fórmulas) num catálogo tipado; motor e Codex leem do mesmo lugar.
- [ ] Codex gera as tabelas de regra a partir desse catálogo.
- [ ] Corrigir textos: ano da trama, chamada "Crie sua ficha" da Home.

Decisões **(Paulo)** desta fase:
1. Degraus de dados de teste: 3/6 (manual) ou 4/8 (código)? Faixa de 10–11 pontos.
2. Escudo vira barreira separada do PV?
3. Regeneração de PE por turno entra?
4. Orçamento de ações por turno.
5. Ponto vital: custo/teste? vale para cura?
6. Acerto/esquiva existem?
7. Personagem a 0 PV: pula turno, cai, morre?

## Fase 2 — Combate confiável

Objetivo: nenhuma ação parcial, duplicada ou forjada.

- [ ] Resolução da ação em **uma função no servidor** (RPC Postgres ou Edge Function): valida turno, autoria, recursos e alvo; rola; aplica efeito, PE, recarga e log numa transação.
- [ ] Identificador único por ação (idempotência contra clique duplo e reconexão).
- [ ] Log de combate persistido (autor, alvo, valores antes/depois, regra aplicada) e correção pelo mestre sem apagar histórico.
- [ ] Pular participante a 0 PV; marcar inimigo derrotado.
- [ ] Jogador encerra o próprio turno.
- [ ] Realtime granular (atualizar só a linha alterada, não refazer todas as consultas).
- [ ] `startBattle` com erro visível e rollback; permitir o mesmo inimigo várias vezes; limpar instâncias ao encerrar; remover botão "instanciar".
- [ ] Criação de conta + perfil + ficha numa Edge Function (fecha cadastro público e cadastro pela metade).

## Fase 3 — Modo simples aprimorado (UX)

Objetivo: o jogador entende o que fez e por quê.

- [ ] Fluxo curto: habilidade → alvo → prévia (custo, faixa de resultado) → confirmar → resultado.
- [ ] "Ver cálculo": dano bruto → crítico/vital → mitigação → barreira → PV perdido.
- [ ] Motivo de ação indisponível ("falta 40 PE", "recarga: 2 rodadas").
- [ ] Iniciativa e PV de todos visíveis no celular e fora do próprio turno.
- [ ] Toasts de erro/reconexão; nunca anunciar sucesso antes da confirmação.
- [ ] Animações rápidas, velocidade configurável, respeito a "reduzir movimento" em todos os componentes; sons opcionais.
- [ ] Revisão mobile da ficha; PV/PE atuais acompanham novo máximo.
- [ ] Home: frase de entrada clara, guia "como entrar na campanha", encurtar a espera de 3,7 s em visitas recorrentes.
- [ ] Retratos no Supabase Storage com compressão (sai do data URL).

## Fase 4 — Estados com duração (o desenho da Beta 1.9)

Objetivo: uma habilidade pode deixar um efeito **no tempo** — não só o golpe do instante. É o que transforma "bater mais forte" em escolha ("aplico veneno agora e detono depois?").

### O que já existe (não começar do zero)

- `src/lib/conditions.ts` — catálogo **pronto e testado, ainda desligado**: queimadura (5% do PV máx, início do turno, 3 acúmulos), veneno (4%, fim do turno, 4 acúmulos), corrosão (Resistência −2), lentidão (Agilidade −2), foco (Intelecto +2) e regeneração (5% de cura, início do turno), com `tick`, `maxStacks`, `beneficial` e `description`.
- `battle_effects` (SQL) já guarda `amount`, `remaining_turns`, `skip_next_tick`, `label`, `element`, `source_participant_id` e `ability_id`, com **slot único** por (alvo, kind, attribute, element).
- `combat_next_turn` (SQL) **já decrementa e expira por turno do alvo** e devolve a lista de expirados.
- A reação *Congelamento* já insere um debuff `{Agilidade −3, 1 turno, rótulo 'Congelado'}` — é o **molde** de uma condição.
- `AbilityDefinition` já tem `duration` (1–20 turnos do alvo) para buff/debuff/controle/preparação, e o portão `COMBAT_SUPPORTED_KINDS` limita o que o motor aceita.

### O que falta (o trabalho da fase)

- [ ] Novo `kind: 'condicao'` em `battle_effects` + colunas `condition_id` e `stacks`; ajustar as constraints e o índice único; liberar `condicao` no `combat_ability_supported`.
- [ ] Efeito novo na habilidade (`kind: 'condicao'` com `conditionId`, `stacks` e `duration`), no criador (`AbilityBuilder`) e no portão do combate.
- [ ] `combat_use_ability`: aplica/renova a condição (renova a duração e soma acúmulos até o `maxStacks`).
- [ ] `combat_next_turn`: aplica o **tick** no início/fim do turno do alvo (dano/cura) **passando pelo `combat_apply_damage`** — logo, respeitando mitigação, barreira e reações — e logando o resultado.
- [ ] VTT: chip da condição no token (nome + acúmulos + turnos), número flutuante do tick e linha no log.
- [ ] Ordem de resolução fixada e coberta por teste (`tests/combat-sql.mjs`).
- [ ] Valores efetivos calculados sobre os atributos base preservados (o traço guardado nunca muda por causa de estado).

### Decisões pendentes **(Paulo)**

1. Duração por **turnos do alvo** (recomendado — é o que o código já faz e o log de expiração já existe) ou por **rodadas**?
2. Tick por **% do PV máximo** (recomendado: 5% queimadura, 4% veneno) ou **valor fixo por acúmulo**?
3. O tick **passa por mitigação/barreira** (recomendado) ou ignora escudo?
4. O tick pode **nocautear** (PV 0)? Hoje ninguém marca derrotado no combate.
5. **Primeiro lote** (recomendado): Queimadura, Veneno, Congelado, Molhado e Regeneração.
6. Reaplicar **renova a duração e acumula** até o máximo (recomendado) ou só renova?

### Depois (terceira parte do desenho)

- [ ] **Detonação**: consumir a condição para pagar o dano acumulado (ex.: veneno = 4% × acúmulos). Cria o ciclo "aplicar → acumular → detonar".
- [ ] Ícone + nome + duração na UI (não só cor).

## Fase 5 — Reações elementais

- [ ] Catálogo de receitas: gatilho (estado + elemento + comportamento), consumo, prioridade, efeito, limite.
- [ ] Primeiro lote **(Paulo)**: Molhado + Élix (Condução), Molhado + Glácis (gelo), Resfriado + Ignis (choque térmico).
- [ ] Máximo de uma reação derivada por resolução; sem ciclos.
- [ ] Depende da Fase 4: **Molhado** e **Resfriado** precisam existir como condição para a reação ter gatilho (a reação consome o estado e paga o efeito).
- [x] Já implementado (Beta 1.1, fases 4-5), com valores provisórios: Vaporização, Derretimento, Congelamento, Condução, Alastramento e Germinação.

## Fase 6 — Modo de combos

- [ ] Dados de decisão (poucos, ex. 3d6) persistidos ao revelar — F5 não rerrola.
- [ ] Bandeja de dados: alocar em módulos preparar/transformar/finalizar; desfazer antes de confirmar; teclado e toque além de arrastar.
- [ ] Orçamento único de potência por ação; custo equivalente ao modo simples.
- [ ] Identidade por classe na manipulação de dados (Velocista, Sentinela, Marionetista, Suporte, Arcano) **(Paulo)**.
- [ ] Modo escolhido por jogador, habilitado por campanha; testar em encontros separados primeiro.
- [ ] Tutorial curto e simulador de treino.

## Fase 7 — Cooperação e expansão

- [ ] Combos entre aliados usando preparações persistentes.
- [ ] Laboratório de habilidades do mestre (composição estruturada + prévia; nada de fórmula livre executada como código).
- [ ] Ideias autorais: sobrecarga elemental, telemetria dos Vigias, objetivos de combate, assinatura energética.
- [ ] NPC aliado sem login.
- [ ] Sistema Cardinal (Cifras) **(Paulo)**.

## Trilha paralela — Conteúdo

- [ ] **Livro**: leitura de capítulos de `book_chapters` em Markdown, por temporada; editor simples para o mestre publicar. Começar com 1 capítulo ou resumo da T1.
- [ ] Codex lendo `lore_entries`/glossário do banco (opcional).
- [ ] Upload de arte de item (Storage).

## Trilha posterior — Arena

- [ ] Mapa com fundo, tokens arrastáveis e desenho, sincronizado por Realtime (`battle_tokens`, `battle_strokes`). Só depois das fases 2–3.

---

## Bibliotecas que ajudam

Versões a confirmar na instalação. Preferir poucas dependências; cada uma resolve um item concreto acima.

| Fase | Biblioteca | Para quê | Observação |
|---|---|---|---|
| 0 | `vitest` | Testes do motor | Integra nativo com Vite; zero config |
| 0 | `fast-check` | Testes de propriedade (ex.: "dano nunca negativo", "nunca mais de 200 dados") | Ótimo para regras com muitos extremos |
| 0 | `typescript-eslint` + `eslint-plugin-react-hooks` | Restaurar o lint | Config flat em `eslint.config.js` |
| 0–1 | `pure-rand` (ou `seedrandom`) | RNG semeado e injetável | Simulações reproduzíveis; mesmo seed = mesma luta |
| 1 | `zod` | Validar catálogos de regras, habilidades, estados e reações | Tipos TS derivados do schema; reaproveitável na Edge Function |
| 1 | `@dice-roller/rpg-dice-roller` | Notação de dados completa (`kh`, `dl`, explosão, rerrolagem) com resultado detalhado | Opcional: só se o parser próprio ficar limitado |
| 1 | `recharts` | Gráficos do simulador (distribuição de dano por nível) | Pode ficar fora do bundle público (rota do mestre) |
| 2 | Supabase Edge Functions (Deno) ou RPC `plpgsql` | Resolução autoritativa e criação de contas | Motor TS puro roda na Edge Function sem reescrever |
| 2–3 | `@tanstack/react-query` | Cache, estados de carregando/erro e invalidação granular via Realtime | Resolve "recarga completa no combate" |
| 2 | `xstate` | Máquina de estados do turno/ação (intenção → prévia → confirmar → resolvido) | Torna o fluxo de combos verificável; adotar quando os combos começarem |
| 3 | `sonner` | Toasts de erro, reconexão e confirmação | Leve, acessível |
| 3 | `browser-image-compression` | Comprimir retrato antes do Storage | Junto da migração do data URL |
| 4–6 | `@dnd-kit/core` | Bandeja de dados arrastável | Suporte a teclado e toque — atende o requisito "arrastar é opção" |
| 6 | `@3d-dice/dice-box` | Dados 3D opcionais para momentos de revelação | Só cosmético; desligável e respeitando "reduzir movimento" |
| Livro | `react-markdown` + `remark-gfm` | Renderizar capítulos | Capítulos guardados como Markdown no banco |
| Arena | `konva` + `react-konva` | Canvas com tokens e desenho | Alternativa mais pesada: `pixi.js` |

Já instaladas e suficientes: `motion` e `gsap` (animação de números e resultados) e `lucide-react` (ícones de estados). O fundo do site é o **Topography** (React Bits): 2 arquivos, WebGL puro, sem dependências — com ele, `three` e `postprocessing` saíram do projeto na Beta 1.8 (o chunk de ~506 kB deixou de existir).

---

## Critérios de sucesso

- Jogador consegue explicar o que fez, por que funcionou e o que faria diferente.
- Nenhum gasto ou efeito duplicado em repetição, F5 ou reconexão.
- Manual, Codex e motor concordam (tabelas geradas da mesma fonte).
- Medir em sessão: tempo de turno, cliques, erros e pedidos de ajuda.
