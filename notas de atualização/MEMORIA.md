# Memória do Projeto — Declínio da Luz

Fonte única sobre **o que o projeto é, o que existe hoje, quais regras valem e o que já aconteceu**.
O que ainda vamos fazer fica em [ROADMAP.md](ROADMAP.md). Configuração e deploy ficam no [README](../README.md).

> Consolida os antigos `docs/CONTEXTO-PROJETO.md`, `docs/PARECER-PROJETO.md`, `notas.md`, `próximos passos.md` e `updates.md` (06/11/2026).
> Regra de manutenção: ao implementar algo, atualize a seção "Estado atual" e acrescente uma entrada no "Histórico". Ao decidir uma regra, mova-a de "Decisões abertas" (no roadmap) para "Regras oficiais".

---

## 1. Visão geral

Site/app oficial do RPG de mesa **Declínio da Luz**, criado e mestrado por Paulo (**prlcheater**). O universo gira em torno dos **Vigias Elementalistas**. A Temporada 1 foi concluída (9 meses de mesa, sessões no Discord); a Temporada 2 está em andamento com os jogadores atuais.

Duas frentes:

1. **Pública** — lore (Home + Codex) e leitura do Livro por temporada.
2. **Logada** — ficha interativa, criação de ficha, painel do mestre e combate por turnos em tempo real.

Estética: **RPG futurista**, escuro, luminoso e animado (componentes React Bits copiados para `src/components`, customizáveis).

### Stack

| Camada | Tecnologia |
|---|---|
| Front | React 18 + Vite 5 + TypeScript + Tailwind 3 |
| Animação | GSAP + Lenis, Motion, Three.js + postprocessing, React Bits |
| Back | Supabase (Postgres + Auth + RLS + Realtime) |
| Deploy | Vercel (push na `main` publica na hora) + Supabase Cloud |

### Arquivos-chave

| Arquivo | Papel |
|---|---|
| `src/lib/diceEngine.ts` | Motor puro de dados e dano (sem React/Supabase) |
| `src/lib/items.ts` | Qualidades de item (Regular/Raro/Mítico/Exótico) e bônus por atributo |
| `src/lib/gameData.ts` | Elementos, classes e roadmap do Expresso Astral (conteúdo fixo) |
| `src/pages/player/Vtt.tsx` | Mesa de combate (VTT): tela, turnos e ações |
| `src/components/vtt/useVttData.ts` | Dados e Realtime do VTT (carga completa só ao abrir; o resto pontual) |
| `src/components/vtt/VttToken.tsx` | Token do mapa (memoizado) e cache de imagens |
| `tests/combat-sql-2.2.mjs` | Teste da cadeia SQL inteira (01 → 18) em Postgres de memória |
| `src/pages/player/MinhaFicha.tsx` | Ficha (~1.300 linhas) |
| `supabase/01_schema.sql` … `07_seed.sql` (índice em `00_LEIA-ME.md`) | Banco, RLS, funções e dados fixos |
| `docs/MANUAL DECLÍNIO.docx` | Manual de regras e lore escrito por Paulo |

---

## 2. Universo (resumo)

- A humanidade alcança uma **Era Dourada** de expansão pelo sistema solar.
- **Catástrofe de Pandora (2222)**: colapso, corrupção e **Matéria Negra**. Duzentos anos de recuo até a consolidação da **Última Cidade** — que volta a ficar instável.
- Pessoas com afinidade natural passam a controlar elementos, mediados por tecnologia: os **elementalistas**.
- **Nove elementos** (Aura é restrito) e **cinco classes**. Classe e elemento são eixos independentes de identidade.
- **Expresso Astral (T1)**: o grupo percorre o sistema solar até encontrar **O Observador**, entidade consciente movida pela corrupção, e o derrota. Ao voltar, os heróis são **caçados pela própria humanidade**. O motivo é o gatilho da T2 e **é um mistério que o site não deve resolver**.

### Roadmap do Expresso Astral (T1)

| # | Local | Antagonista / conflito |
|---|---|---|
| 1 | Terra | Rainha Bruxa Necrófoga **Nirlith** |
| 2 | Vênus | **Kayatl** e **Zephyra**, filhas do imperador profano |
| 3 | Lua | **Caronte**, experimento fractal/humano corrompido |
| 4 | Marte | **Dravarthum**, profano ancestral, em seu Mundo Trono |
| 5 | Saturno | O Imperador Profano e a **Mente Bélica** |
| 6 | Urano | **Maxmilian Gold** e o **Mundo dos Sonhos** |
| 7 | Europa | Luta final contra **O Observador** |

Conteúdo narrativo completo vem do manual de Paulo. Novas ideias não estabelecem fatos de lore sem ele.

---

## 3. Estado atual do app

| Área | Situação |
|---|---|
| Home | Pronta: hero animado, universo, temporadas, 9 elementos, 5 classes, roadmap do Expresso Astral, teaser do Livro, CTA |
| Codex | Pronto: abas Visão Geral, Elementos, Classes, Sistema e Ficha. Conteúdo fixo no código (não lê `lore_entries`/`story_arcs`) |
| Livro | **Só "Em breve"**. Tabela `book_chapters` existe, sem uso |
| Login | Nome do Elementalista + PIN de 4 dígitos. Sem cadastro público, sem Discord OAuth. Mestre vai ao painel; jogador vai à ficha |
| Ficha | Pronta (detalhes abaixo) |
| Criar Ficha | Só o mestre; cria login + ficha juntos |
| Inimigos | Cadastro por tier (Comum, Elite, Boss) com traços, habilidades e elemento |
| Combate | Iniciativa, turnos, alvos, energia, recarga, mitigação e números flutuantes em tempo real |
| Upload de item | Não implementado (o item tem nome, qualidade e atributos afetados; sem imagem) |
| Lore | Texto livre por ficha, editável pelo dono e pelo mestre (aba "Lore") |
| Mapa de batalha | Pronto (VTT, 1.4): upload 16:9 no Storage, tokens arrastáveis e camada de desenho |
| Testes / lint | `npm run lint` e `npm test` (Vitest) funcionam; cobertura inicial do motor `diceEngine` |

### Login e contas

- Nome vira e-mail fictício (`nome-sem-acento@example.com`); PIN vira senha com sufixo `-vigia-declinio`.
- Roles: **player** e **mestre**. Mestre cria, edita e remove qualquer ficha; player vê a própria e ajusta só PV/PE atuais (imposto pelo banco).
- Excluir uma ficha exclui o login do jogador (não o de um mestre).
- Logado, o menu mostra o nome do elementalista no lugar de "Área do Player".

### Ficha

Abas: Status, Habilidades, Dados, Perícias, Equipamento e Lore. Identidade (nome, título, retrato "Vulto" com recorte), nível com barra de XP visual, ícones de elemento e classe, Créditos e Cifras, PV e PE (máximo por fórmula, atual ajustável), traços (Ataque, Resistência, Agilidade, Intelecto, Carisma), habilidades (tier Comum/Especial/Suprema, efeito Dano/Cura/Escudo, botão de usar), dados (testes por dificuldade e histórico), perícias passivas, equipamento (Vestimenta, Item de Classe, Arma), Bolsa e **Lore** (texto livre).

Qualidades de item: **Regular** (cinza, sem bônus), **Raro** (azul, +1), **Mítico** (roxo, +2), **Exótico** (dourado, +4). Ao criar o item o mestre escolhe a qualidade e **quais atributos** ele afeta (Ataque, Resistência, Agilidade, Intelecto, Carisma — ou "Tudo"); o degrau da qualidade soma em cada atributo marcado, e nada marcado significa item sem efeito. Os bônus entram nos traços efetivos da ficha (os testes de Status já rolam com eles).

### Visual

Fundo de curvas de nível em 3D (React Bits **Topography**, WebGL puro, na cor `#b497cf`) que sobe sob o cursor e pulsa no clique, scroll suave (desligado com "reduzir movimento"), cards com borda que brilha no cursor, textos com gradiente animado, revelação letra a letra, seções com fade no scroll.

---

## 4. Regras oficiais (confirmadas)

- Uma ficha ativa por jogador (garantido pelo banco); ficha antiga é arquivada, não apagada.
- Nível máximo **125**. Máximo de **10** pontos base por traço. Todo elementalista começa com **5 pontos de status** (nível 1 incluso) e ganha **+2 a cada 5 níveis** — no nível máximo sobram 5 pontos, porque o teto de 10 por traço foi mantido (decisão do Paulo, 04/12/2026).
- Elementos e classes são listas fixas (`07_seed.sql`).
- PV/PE atuais: jogador e mestre editam. Máximos saem de fórmula; só o mestre altera nível e traços.
- **Sistema Cardinal** (Cifras evoluem habilidades): só o campo existe; regras a definir.
- **Direção de Paulo (04/11/2026):** as diferenças entre código e manual **não significam que o código está errado** — Paulo adaptou a matemática de propósito. Alinhar significa avaliar as adaptações e atualizar a referência oficial, não restaurar o DOCX automaticamente.

### Matemática implementada hoje (`diceEngine.ts`)

| Parte | Comportamento |
|---|---|
| Dados de teste | `min(6, floor(traço/4) + 1)` d20; dificuldade soma/remove dados e aplica modificador (mínimo 1 dado; favorável pode passar de 6) |
| Resultado do teste | Maior d20 + traço + modificador |
| Dados de habilidade | `min(200, traço escalador × 10)` |
| Comum | d2, +3 × nível da habilidade, custo 10% do PE máx., recarga 0 |
| Especial | d4, +15 × nível, custo 25%, recarga 1 rodada |
| Suprema | d8, +75 × nível, custo 50%, recarga 3 rodadas |
| Crítico | d20 separado; 20 dobra o resultado |
| Ponto vital | Dobra o resultado; acumula com crítico; é uma caixa de seleção sem custo |
| Mitigação | Soma de d10 (conjunto de Resistência) + Resistência |
| PV máx. | 500 + Resistência × 150 + nível × 10 |
| PE máx. | 300 + Intelecto × 100 + nível × 8 |
| Iniciativa | 1d20 + nível |
| Regeneração | 15% do PE máx. existe como função, **não é aplicada** em combate |

Observação: muitos dados somados ficam estáveis. 100d2+3 tem média 153 e desvio de só 5 — a variação real vem dos multiplicadores (crítico, ponto vital). Animar mais dados não cria mais decisão.

---

## 5. Problemas conhecidos (encontrados lendo o código, não reproduzidos em partida)

**Divergências de regra/texto**
- Codex/manual: 2d20 com 3 pontos e 3d20 com 6. Código: 4 e 8. Manual não cobre 10–11 pontos.
- Ano da trama: contexto antigo diz 2422; Home diz 2446.
- Home diz "Crie sua ficha", mas só o mestre cria.
- Comentários em `diceEngine.ts` e `schema.sql` citam `roadmap-sistema-rpg.md`, que não existe; `gameData.ts` cita `docs/CONTEXTO-PROJETO.md` (agora consolidado aqui).

**Combate**
- Ações por turno sem limite (só PE e recarga limitam). Exceção: o ataque básico vale 1x por turno (2.2).
- (4.9 resolveu) Esquiva: 3% por ponto de Agilidade, até 30%, metade do dano.
- Escudo é cura limitada ao PV máximo (inútil com vida cheia).
- (4.9 resolveu) Ponto vital: só dano, 1 vez por rodada.
- Turno não pula quem tem 0 PV; inimigo não é marcado derrotado.
- Só o mestre passa turno; jogador fora do turno não vê PV dos participantes.
- Cada ficha de inimigo só entra uma vez por combate; instâncias criadas ficam listadas depois da luta; botão "instanciar" do Painel de Inimigos é inútil.
- `startBattle` falha em silêncio (luta ativa e vazia).
- Encerrar combate ainda são várias operações no navegador (pode parar pela metade).
- A fórmula do PV máximo está repetida no SQL (várias funções) e no TypeScript; mudar uma sem as outras desalinha.
- `MinhaFicha.tsx` (~1.300 linhas) mistura dados, regra e tela.

**Fichas e contas**
- Criação em etapas (login, perfil, ficha) pode deixar cadastro incompleto.
- Sem `07_seed.sql`, ficha é salva sem classe/elemento e sem aviso.
- PV/PE atuais não acompanham novo máximo ao mudar traços.
- Não existe NPC aliado (toda ficha aliada exige login).
- Jogador sem ficha cai numa tela sem orientação.

**Segurança**
- Cadastro aberto via chave anon (vira no máximo `player`). Fechar exige Edge Function.
- PIN de 4 dígitos (10.000 combinações); sufixo da senha é público.

**Desempenho e qualidade**
- Retrato salvo como data URL em `portrait_url`, trafegando em toda consulta.
- A Home espera ~1,9 s para liberar as revelações (animações aceleradas em 2x na Beta 1.7).
- `npm audit` (07/12/2026, depois do `audit fix`): 8 vulnerabilidades. No site publicado só o React Router 6 (correção exige a 7); o resto é ferramenta de desenvolvimento (Vite 5, Vitest 2), que pede troca de versão principal.

---

## 6. Pareceres e direção de produto

### Parecer inicial (04/11/2026, Codex)

Projeto com público claro, gancho narrativo forte (vencer a ameaça externa não resolve a relação com a humanidade — preservar o mistério) e ferramentas úteis à mesa. Ganho seguinte: **coerência e confiabilidade** antes de ampliar. Ordem sugerida: regras oficiais → sessão completa validada → entrada para novos jogadores e Livro → mobile, lint e testes → mapa.

Sugestão editorial para a Home: *"Um RPG de mesa de ficção científica em que Vigias Elementalistas enfrentam a corrupção do sistema solar e as consequências das próprias escolhas."*

### Direção de evolução (04/11/2026, conversa com Paulo)

**Princípio:** automatizar a contabilidade e tornar visíveis as escolhas. O jogador decide intenção, risco, alvo e combinação; o app conta recursos, aplica regras e explica o resultado. Mais cliques não resolvem repetição; mais decisões relevantes sim.

Metas:
- **Modo simples**: a facilidade atual, com resultado mais legível ("ver cálculo").
- **Modo de combos**: poucos dados de decisão alocados em módulos (preparar → transformar → finalizar), sem liberar várias habilidades pelo preço de uma.
- Habilidades como **composição de comportamentos**: identidade + elemento + entrega + escalamento + comportamentos + condições + custo + restrições.
- **Estados** (lentidão, veneno, corrosão, resfriamento/congelamento, condutividade, queimadura, foco, barreira, interferência), com origem, duração, acúmulo e regra de reaplicação explícita. Atributos base preservados; valores efetivos calculados (inspiração: Active Effects do Foundry VTT).
- **Reações elementais** por *estado presente + elemento recebido + comportamento*, ex.: Molhado + Élix = Condução; Resfriado + Ignis = Choque térmico. Poucas reações, consumo explícito, no máximo uma reação derivada por resolução no início.
- Referências: Dicey Dungeons (identidade por manipulação de dados — ex.: cada classe manipula dados de um jeito), Foundry VTT (efeitos rastreáveis), Lancer/COMP-CON (laboratório de habilidades).
- Ideias autorais para depois: sobrecarga elemental, dissipação térmica, interferência, telemetria dos Vigias, assinatura energética, objetivos de combate, simulador de treino.

Tudo acima é **hipótese de protótipo**; nenhum número vira regra sem Paulo e teste de mesa.

---

## 7. Histórico

### 06/11/2026 — Organização da documentação
- Documentação consolidada em `MEMORIA.md` (este arquivo) e `ROADMAP.md`.

### 04/11/2026 — Direção de evolução
- Registrada a direção de produto para regras, combos, estados, reações e UX (ex-`updates.md`).
- Removidos os botões de criar ficha da Área do Mestre; correção de corte de letras em textos com gradiente.

### 04/11/2026 — Login
- Depois do login, mestre vai ao painel e jogador à ficha (substitui a decisão de 16/08).

### 04/11/2026 — Segurança, combate e telas
Requer `supabase/02_seguranca-e-combate.sql`.
- Segurança: conta não se promove mais a mestre; jogador só altera PV/PE atuais pela API; excluir ficha de mestre não apaga o login.
- Combate: jogador enxerga os participantes; PV ajustado no banco (golpes simultâneos não se sobrescrevem); falha no efeito aborta antes de gastar PE/recarga; tabelas no Realtime.
- Telas: fim das telas em branco (sem perfil, banco fora, ficha de inimigo); login distingue PIN errado de servidor fora; aviso de alteração não salva; PV/PE por teclado salvos; nível limitado a 125; confirmação ao excluir inimigo.
- Projeto: `README.md`, `07_seed.sql` e `vercel.json`.

### 16/08/2026
- Login e F5 levavam à Home (revertido em 04/11).
- Menu mostra "Seja bem-vindo, {nome}".
- Ícones de elemento/classe maiores; nível +2px.
- Raridades corrigidas: Regular, Raro, Lendário, Exótico.

### Antes
- Rolagem de dados no estilo Rollem Rocks (Discord), cálculo automático de dano e combate por turnos em tempo real sem mapa.


## Direção aprovada — Beta 1.1 (08/11/2026)

Planejamento registrado no documento Beta 1.1 (arquivado no histórico do Git), sem alteração de código ou banco nesta rodada. Paulo aprovou criação por campos estruturados, habilidades compostas, atributo escalador separado do atributo modificado, ausência de fogo amigo e movimentação ativa somente própria. Intelecto deve participar da execução da maioria das habilidades energéticas; Carisma pode escalar habilidades e receber modificadores. Reações devem acrescentar benefícios à estratégia, sem cancelamentos.

O CSV original de reações foi substituído pelo catálogo em `src/lib/reactions.ts`; conflitos com a orientação verbal e adaptações estão explícitos no plano. Valores, dificuldades, durações e regras de resistência ainda exigem calibração. Estas diretrizes de evolução não substituem a descrição do motor atualmente implementado.


### 08/11/2026 — Beta 1.1, fase 1 implementada localmente

Criador compartilhado com escalador configurável, definição estruturada e rascunhos bloqueados na UI. Habilidades antigas preservadas. Patch SQL preparado, ainda não aplicado nesta sessão. Banco real/publicação pendentes. Próxima etapa: buffs, debuffs e barreiras.

### 09/11/2026 — Beta 1.1, fases 2 e 3 implementadas localmente

Buffs, debuffs e barreira (escudo deixou de curar) com atributos efetivos e expiração por turno do alvo. Ação de habilidade e passagem de turno resolvidas no servidor numa transação, com log persistido e idempotência. Rascunhos antigos exigem habilitação explícita do mestre. Patch `05_combate-servidor.sql` testado em Postgres local, ainda não aplicado no Supabase. Regras provisórias e checklist de publicação da época ficaram arquivados no histórico do Git.

### 10/11/2026 — Beta 1.1, fases 4 e 5 implementadas localmente

Marcas elementais com origem e duração, e o primeiro lote de reações: Vaporização, Derretimento, Congelamento, Condução, Alastramento e Germinação. Os valores são provisórios. Patch `06_elementos-e-reacoes.sql` testado em Postgres local, ainda não aplicado no Supabase (ordem: 05 → 06 → frontend). Detalhes arquivados no histórico do Git.

### 13/11/2026 — Beta 1.2, rodada 1: limpeza e consolidação

Removidos artefatos que só serviam de orientação: notas de rodada Beta 1.0, fichas de mestre/NPCs, plano Beta 1.1 e checklist de fases, além do CSV original de reações e dos prints locais de `beta-check.local/`. O conteúdo relevante foi consolidado em `MEMORIA.md` e `ROADMAP.md`; o texto original continua acessível no histórico do Git. Roadmap reposicionado para o ciclo Beta 1.2 → 1.4, com o VTT como alvo da 1.4.

### 13/11/2026 — Beta 1.2, rodada 2: scripts SQL numerados

Os scripts do banco passaram a ter prefixo numérico, na ordem de execução: `01_schema.sql`, `02_seguranca-e-combate.sql`, `03_fichas-mestre-npcs.sql`, `04_habilidades-estruturadas.sql`, `05_combate-servidor.sql`, `06_elementos-e-reacoes.sql` e `07_seed.sql`. Criado o índice `supabase/00_LEIA-ME.md` (o que rodar em banco novo e em banco já em uso) e reservados `08_beta-1.3-estados.sql` e `09_beta-1.4-vtt.sql`. Referências atualizadas no `README.md`, no teste `tests/combat-sql.mjs` e nos cabeçalhos dos próprios SQL. Nenhuma mudança de conteúdo no banco: apenas renomeação (o histórico do Git preserva os nomes antigos).

### 13/11/2026 — Beta 1.2, rodada 3: lint, Vitest e RNG injetável

Restaurado o lint com config flat (`eslint.config.js`): `typescript-eslint` + `eslint-plugin-react-hooks` + `eslint-plugin-react-refresh`. `npm run lint` volta a funcionar (o wrapper `@typescript-eslint/no-unused-expressions` crasha com a versão de ESLint em uso e ficou desligado; o `tsc` cobre esse caso). Adicionado Vitest (`npm test` / `npm run test:watch`) com a primeira cobertura do motor `src/lib/diceEngine.test.ts` (17 testes: pool, teste de dificuldade, notação de dados, dano/crítico/ponto vital, mitigação, PV/PE, custo de energia, recarga e severidade). O motor ganhou RNG injetável (`setRandomSource`, `resetRandomSource`, `createSeededRandom` — mulberry32) para testes e simulações reproduzíveis, mantendo `Math.random` como padrão.

### 13/11/2026 — Beta 1.2, rodada 4: code splitting, limites e correção do lint/build

`App.tsx` passou a carregar todas as rotas com `React.lazy` + `Suspense` (só a Home fica no bundle inicial). O `vite.config.ts` ganhou `manualChunks` para separar `three`, `gsap`, `motion` e `supabase`, eliminando o aviso de chunk grande (maior chunk agora: `three` ~506 kB; o `index` caiu de ~1.220 kB para ~318 kB). A rolagem livre foi limitada no motor (`FREE_ROLL_MAX_DICE = 200`, `FREE_ROLL_MAX_SIDES = 1000`) com aviso na ficha, e a cobertura subiu para 19 testes. Corrigidos os erros que apareciam nas verificações: o bloco JS/JSX do ESLint não registrava o plugin `react-hooks` (causava "Definition for rule not found" no `TextType.jsx`), removidas duas diretivas `eslint-disable` sem uso (`Combate.tsx`, `PainelInimigos.tsx`) e ajustados comentários que citavam arquivos inexistentes (`roadmap-sistema-rpg.md`, `docs/CONTEXTO-PROJETO.md`). Verificação final: `npm run lint` (exit 0), `npm test` (19/19) e `npm run build` (exit 0).

### 13/11/2026 — Beta 1.2, rodada 5: versão do app e box "Beta"

O `package.json` voltou a versionar de verdade (`1.2.0`) e o Vite injeta esse valor como `__APP_VERSION__` (`define` em `vite.config.ts`), mantendo o número numa fonte só. Novo `src/lib/appVersion.ts` expõe `APP_VERSION`, `APP_CHANNEL` (`'beta'`) e `APP_LABEL` (`"BETA 1.2.0"`). Criado o componente `VersionBadge`: box azul com gradiente animado do azul profundo ao azul claro (reutilizando `BorderGlow` + `GradientText`), exibido em destaque no hero da Home e em versão compacta fixa no canto inferior esquerdo das telas internas. Subir a versão do app passa a ser só editar `package.json`.

### 13/11/2026 — Beta 1.2, rodada 6: tipos de combate em módulo próprio

Os tipos de linha de tabela e de resultado das RPCs de combate saíram de `Combate.tsx` para `src/lib/combatTypes.ts` (`BattleRow`, `EffectRow`, `ParticipantRow`, `CharacterData`, `EnemyInstanceData`, `AbilityRow`, `Target`, toasts, `DistributiveOmit`, etc.). Movimentação sem mudança de comportamento: reduz a duplicação e prepara o reúso no VTT (Beta 1.4). Verificação: lint, testes e build em verde.

### 13/11/2026 — Beta 1.2 publicada na main; início do alicerce da Beta 1.3

A Beta 1.2 (limpeza de artefatos, scripts SQL numerados, lint/Vitest, RNG injetável, code splitting, versionamento com a box Beta azul e extração dos tipos de combate) foi integrada à `main` (merge `6885139`) e enviada ao GitHub — a Vercel publica a partir daí. **Sem alterações de banco.** Início da Beta 1.3: criado o catálogo de condições de combate em `src/lib/conditions.ts` (queimadura, veneno, corrosão, lentidão, foco, regeneração), com valores **provisórios** centralizados e testes em `src/lib/conditions.test.ts`. A ligação ao combate e o patch `08_beta-1.3-estados.sql` entram nas próximas rodadas.

### 13/11/2026 — Beta 1.4, rodada 1: alicerce do VTT e ajuste do card Beta

O card Beta saiu da Home e passou a aparecer somente na area logada (`/player/*`), no mesmo canto inferior esquerdo. Inicio do VTT: criado o patch `supabase/09_beta-1.4-vtt.sql` (battle_maps, battle_tokens, battle_strokes; RLS com dono/mestre; RPC `vtt_move_token`; Realtime) — aplicar no Supabase. Adicionado `src/lib/vttTypes.ts`, instalados `konva` e `react-konva` e criada a pagina `src/pages/player/Vtt.tsx` (rota `/player/vtt` e card "Mesa de combate" no painel do mestre): mapa de fundo, tokens circulares arrastaveis (dono/mestre) com anel de PV, HUD do jogador (sup. esq.), inimigos (sup. dir.) e aliados (inf. esq.), sincronizacao por Realtime. Proximas rodadas: turno, selecao de alvo e leque de habilidades; mapa/participantes no setup do mestre. Verificacao: tsc, lint e testes (24/24) em verde.
### 14/11/2026 — Beta 1.4, rodada 2: mapa por upload e setup do mestre

O mapa do VTT agora vem de upload de arquivo local, recortado em 16:9 no cliente e guardado no Supabase Storage. Novo patch `supabase/10_beta-1.4-mapa-storage.sql` (bucket `battle-maps` público para leitura; envio e alteração apenas do mestre). Adicionados `src/lib/mapUpload.ts` (recorte 16:9 + upload) e `src/components/vtt/VttSetup.tsx`: o mestre prepara a mesa escolhendo o mapa e os participantes (fichas + quantidade de inimigos); o sistema cria o combate, as instâncias dos inimigos, o mapa e distribui os tokens automaticamente. Se já existe combate sem mapa, a tela pede apenas o mapa. Verificação: tsc, lint e testes (24/24).

### 14/11/2026 — Beta 1.4, rodada 3: turno, alvo e leque de habilidades

O VTT agora tem o ciclo de combate: destaque de quem age, botao de proximo turno/encerrar (via `combat_next_turn`), clique no alvo (inimigo = atacar, aliado = apoiar) abrindo o leque de habilidades (filtrando as prontas por PE, recarga e compatibilidade de alvo), execucao pela RPC `combat_use_ability` e dano colorido por severidade (reuso de `damageSeverity`) com o numero flutuante sobre o alvo. Marcas elementais aparecem nos tokens e os estados entram por Realtime. Novo componente `src/components/vtt/VttActionPanel.tsx`; `src/pages/player/Vtt.tsx` reescrita com o ciclo completo. Verificacao: tsc, lint e testes (24/24).

### 14/11/2026 — Beta 1.4, rodada 4: polimento do VTT

Ordem de iniciativa em faixa no topo (turno atual destacado), barra de PE dos aliados na HUD e botoes de "testar traco" (rolagem pelo motor, resultado na linha de aviso) para quem tem o turno.

### 14/11/2026 — Beta 1.4, rodada 5: combate legado aposentado; higienizacao

A rota `/player/combate` agora redireciona para `/player/vtt` e o arquivo `src/pages/player/Combate.tsx` foi removido. O card "Combate (legado)" saiu do painel do mestre e o link da ficha aponta para a Mesa de combate. Auditoria confirmou que `AbilityCombatStatus` e `ImageCropModal` seguem em uso. Verificacao: tsc, lint e testes (24/24).

### 14/11/2026 — Beta 1.5: reprojeto dos Dados + Central de Dados

Testes da ficha reprojetados: Favoravel +2, Regular 0, Dificil -4, Severa -8 (o numero de d20 passou a depender so do traco; o poolDelta saiu). Cada rolagem (teste de traco ou livre) agora: e salva em `dice_rolls` (patch `11_beta-1.5-central-de-dados.sql`), dispara um OVERLAY animado (fundo com blur + numero grande reusando CountUp/TextType/motion) que se esconde 5s apos o fim da animacao, e e transmitida por Realtime broadcast — o mestre ve no momento. Nova area Central de Dados (`/player/mestre/dados`, card no painel) lista as rolagens dos ultimos 2 dias em formato de chat (icone, nome e resultado), com filtro por jogador e limpeza (`purge_old_dice_rolls`). Verificacao: tsc, lint e testes (24/24).

### 14/11/2026 — Beta 1.6: autor = ficha, overlay 3s, acessibilidade e otimizacoes

(1) O autor do dado passa a ser a FICHA (personagem/NPC/inimigo), nao o login de quem rolou; o mestre pode rolar em qualquer ficha. (2) O overlay do resultado some 3s apos a animacao (era 5s) e ganhou sombra atras do numero. (3) Acessibilidade: escala +1px nos degraus menores (xs 15px, sm 17px) e piso de 12px nos textos arbitrarios (11 arquivos, 36 trocas). (4) Central de Dados com filtro por ORIGEM (Jogadores/NPCs/Inimigos) e por ficha; o painel de Teste de Status virou componente reutilizavel (`DadosPanel`) e tambem aparece na ficha de inimigo. (5) Otimizacoes: cache de imagens dos retratos e `loading=lazy`/`decoding=async`. (6) Versao 1.6.0. Novo patch `12_beta-1.6-dados-origem.sql` (character_name, source, enemy_id).

### 04/12/2026 — Beta 1.7: higiene, Home 2x, Lore e Itens por qualidade

(1) **Higiene**: a rolagem livre saiu da interface e do motor (`rollFreeText`, `parseDiceNotation`, `FREE_ROLL_MAX_*` e o `regenPerTurn` sem uso) — os testes por dificuldade continuam. Os avisos de sistema saíram das telas (resumo de dano no criador de habilidade, "disponivel no combate assim que salva", resumo de habilidade nas fichas e o texto do status de habilidade); o que sobra é o aviso de rascunho. As menções a "últimos 2 dias"/"48h" na Central de Dados viraram "rolagens ao vivo". (2) **Home**: as animações do hero, do título e da navbar caíram para metade do tempo (revelação do título 1,65s, botões em 1,45s, menu em 1,1s). (3) **Lore**: nova aba na ficha com texto livre, salva pelo dono ou pelo mestre; o patch `13_beta-1.7-lore.sql` cria a coluna `characters.lore` e libera esse campo no trigger de proteção. (4) **Itens**: o formulário virou qualidade + atributos afetados (Regular 0, Raro +1, Mítico +2, Exótico +4), com "Tudo" para marcar todos e "nada marcado = item sem efeito"; o item guarda `items.definition` (`{quality, traits}`) e os bônus somam nos traços efetivos da ficha (`src/lib/items.ts`), então os testes de Status já rolam com o total. O slot "Armadura" virou "Vestimenta" (mesmo id `armadura`). O patch `14_beta-1.7-itens.sql` cria `definition`, migra as categorias antigas (comum/epico/lendario) e troca a lista permitida. (5) Versão 1.7.0.

### 04/12/2026 — Beta 1.8: fundo Topography, limpeza de tela e o desenho dos estados

(1) **Fundo:** o site passou a usar o **Topography** (React Bits, `@react-bits/Topography-JS-CSS`: 2 arquivos, WebGL puro, zero dependências novas) no lugar do PixelBlast, mantendo o roxo `#b497cf` e o canvas transparente sobre o `#101010`. Com isso `three` e `postprocessing` saíram do projeto e o chunk de ~506 kB deixou de existir no build (o maior arquivo passou a ser o `index`, com ~354 kB); a entrada `three` do `manualChunks` do `vite.config.ts` e a declaração de módulo do PixelBlast foram removidas. (2) **Limpeza de tela:** saiu o "Pontos disponíveis" da ficha (a regra `floor(nível/5) × 2` continua no motor e nos testes — só não aparece mais) e saíram os parênteses "(+1)/(+2)/(+4)/(sem bônus)" do seletor de qualidade do item; os bônus em si (`+2 Ataque` no card e o `+2` ao lado do atributo) continuam. (3) **Estados com duração:** a ideia ficou especificada no [ROADMAP](ROADMAP.md) (Fase 4), com o patch reservado `15_beta-1.9-condicoes.sql` — modelo da condição, tick no turno do alvo, acúmulos, reaplicação e as decisões que dependem do Paulo. (4) Versão **1.8.0**.

### 04/12/2026 — Beta 1.9: tema neutro, 5 pontos iniciais e os danos contínuos

(1) **Tema neutro:** as superfícies de cards e menus deixaram o roxo escuro (`#121016`/`#120F17`) por **`#171717`** (GlowCard, BorderGlow, GradientText, VersionBadge) e a navbar ficou mais sólida (`bg-base/85` + `blur-lg`). (2) **Legibilidade:** o fundo ganhou um **filtro preto fraco** (variável `--fundo-veu`, 0,26) e o texto solto uma **sombra moderada** — desligada dentro dos cards, que têm superfície sólida. O Topography continua vivo: é filtro plano, sem véu em vignette nem transição. (3) **Regras:** todo elementalista começa com **5 pontos de status** (`BASE_STAT_POINTS`, `5 + floor(nível/5) × 2`); o teto de 10 por traço foi mantido, então os 5 pontos extras do nível 125 ficam sobrando (decisão do Paulo). (4) **Danos contínuos:** catálogo em `src/lib/conditions.ts` com **31 condições** — 8 padrões (lentidão, envenenamento, sangramento, corrosão, fragilidade, enfraquecimento, regeneração, foco) e as de elemento (Ignis: queimadura, crepitação, brasa; Marine: molhado, afogamento; Glácis: congelado, hipotermia, geada; Gaia: germinação, esporos; Élix: eletrocução, espasmo, sobrecarga; Galeo: desorientação, vendaval; Granite: esmagamento, gravidade, petrificação; Umbra: drenagem, maldição, corrosão sombria; Aura: julgamento, purificação). O **% do dano contínuo escala com a fonte** — arma Regular +0 / Raro +1 / Mítico +2 / **Exótico +4**; habilidade Comum +0 / Especial +1 / Suprema +2. Armas agora têm **elemento** e aplicam a marca elemental no golpe (combos com as reações). Nova **aba "Danos contínuos"** (caixas de seleção, condicional por elemento) no criador de habilidade e no formulário do item. Patch `15_beta-1.9-condicoes.sql`: `battle_effects` aceita `kind='condicao'` (com `condition_id`, `stacks`, `pct_hp`, `per_turn_flat`, `tick`, `flags`), `combat_use_ability` aplica/renova e `combat_next_turn` paga o tick no início/fim do turno do alvo, passando pelo `combat_apply_damage`. 37 testes (13 novos de condições). (5) Versão **1.9.0**. (6) **Números flutuantes do dano contínuo:** o patch `16_beta-1.9-tick-vtt.sql` faz o `combat_next_turn` devolver `ticks`, e o VTT mostra o dano (ou a cura, em verde) no token de quem sofre — antes o PV só atualizava por Realtime. Também entraram `supabase/99_verificar-instalacao.sql` (checklist OK/FALTA da instalação, só leitura) e uma otimização no catálogo: as listas por elemento e por tick ficaram **pré-agrupadas no módulo** (`Map`), então os formulários não varrem o catálogo a cada render.

### 04/12/2026 — Beta 1.9.1: menu de vidro, botões de vidro e números flutuantes no VTT

(1) **Menu de vidro:** o topo virou uma **barra flutuante de vidro** (React Bits **GlassSurface**, `@react-bits/GlassSurface-JS-CSS`: 2 arquivos, só React) com o conteúdo por cima; o botão da área do player mostra **só o primeiro nome da ficha** — o "Segunda Temporada" saiu. (2) **Botões:** os primários (eram brancos) e os secundários (eram transparentes com borda) ganharam a mesma película de vidro (`backdrop-filter` + brilho interno + borda translúcida) por **regra global no `index.css`** — nenhum componente precisou ser tocado; e a **sombra de texto saiu de dentro de botões e links** (onde ela só embaçava). (3) **Números flutuantes do dano contínuo:** patch `16_beta-1.9-tick-vtt.sql` faz o `combat_next_turn` devolver `ticks`, e o VTT mostra o dano (ou a cura, em verde) sobre o token de quem sofre — antes o PV só mudava por Realtime. (4) Versão **1.9.1**.

### 04/12/2026 — Beta 2.0.0: menu enxuto, ficha clean e o projeto mais leve

(1) **Menu enxuto:** a barra enorme virou **duas peças compactas de vidro** — a da esquerda só com os 3 itens (ícone no celular, ícone + rótulo a partir de `sm`) e um **chip menor** à direita só com o **primeiro nome da ficha**. O texto em gradiente saiu do menu (e a placa escura atrás das letras do `GradientText` virou transparente). (2) **Ficha clean:** o vidro nos botões agora **exclui a ficha** (`:not(.character-sheet *)`) — lá os botões voltaram ao visual de antes, mais leve e mais legível; os botões brancos do resto do site seguem de vidro, e a sombra de texto continua fora de botões e links. (3) **Mais leve:** o fundo ganhou dois níveis — no toque roda com 14 linhas, sem glitch, sem marcadores, `glow` 0,5 e DPR 1 (o desktop fica com 26 linhas e o efeito cheio); a refração do vidro do menu desliga no toque (fica só o desfoque). (4) Versão **2.0.0**.

### 07/12/2026 — Beta 2.1.0: Home com gradiente, VTT em tela cheia e as Partículas

(1) **Home:** saiu o link "Acompanhar a jornada completa no Livro"; os ícones dos 9 elementos passaram a usar **gradiente** (defs `linearGradient`, mesma paleta da ficha) e o card do **Aura** (restrito) ganhou **cadeado vermelho** + botão **"i"** com balão explicando o porquê. (2) **VTT (visual):** saíram a instrução "Clique no inimigo…" e o botão "Testar visualização" (o mestre virou simplesmente a visão de mestre), o fundo Topography saiu da rota `/player/vtt`, os controles "Testar traço" desceram para **ao lado do HUD aliado** e o indicador de turno virou uma **seta roxa** balançando sobre quem age (overlay HTML/CSS, sem re-render do Konva), com os acentos âmbar do HUD trocados por roxo. (3) **VTT do jogador = tela cheia:** a página inteira é o palco, **sem rodada e sem turno contados**; o mapa 16:9 é desenhado "contido" (barras pretas, sem corte nem distorção — tokens, números e toasts usam o `mapRect`) e sobra só uma pílula com **"Encerrar meu turno"**, tela cheia e voltar. O mestre mantém cabeçalho, ordem e "Próximo turno". (4) **Partículas:** as 9 estão no catálogo (`kind = 'particula'`, **sem dano por turno, 3 turnos renovando, sem teto** de acúmulos). Quem aplica é a **arma** (só se tiver elemento e estiver marcada — campo condicional no formulário) e a **habilidade** (um "aplica / não aplica"); a quantidade é fixa pela fonte — Comum/Regular 1 · Especial/Raro 2 · Suprema/Mítico 3 · Exótico 4. No leque de ações há **"Executar Partículas de {elemento}"** (chips com o gradiente do elemento): consome a pilha e soma dano por partícula pelo tier usado — **Comum 1,5% PV + 10 · Especial 2% + 15 · Suprema 3% + 20** — com o extra caindo no mesmo número flutuante e no log. O **ataque básico** (0 PE, sem recarga, dano de Comum) também pode estourar (tier Comum). O token mostra só o **número** de partículas (colorido pelo elemento), separado das marcas elementais das reações. Patch `17_beta-2.1-particulas.sql`: as 9 condições, `combat_particles_add`/`combat_particles_burst`, a aplicação em `combat_use_ability` (habilidade + arma equipada), o 7º parâmetro `p_estourar` (com drop da assinatura antiga de 6) e o `combat_basic_attack`; a constraint `combat_conditions_kind_check` passou a aceitar `particula` (o `15` também já cria a tabela assim). `99_verificar-instalacao.sql` com as checagens da 2.1 e suíte com 4 testes novos de partículas. (5) Versão **2.1.0**.

### 07/12/2026 — Beta 2.2.0: correções do combate, VTT em tempo real e o app mais leve

Revisão crítica do código da 2.1 (feita com outro modelo) e conserto do que ela encontrou. Requer `supabase/18_beta-2.2-correcoes-combate.sql`.

(1) **Bugs de banco (patch 18):** a constraint `battle_effects_amount_ok` (do 06) exigia `amount > 0`, mas condições e partículas são gravadas com 0 — **toda habilidade com dano contínuo (1.9) ou partículas (2.1) falhava**. Agora `condicao` aceita 0. Em `combat_use_ability`, partículas e estouro eram aplicados depois de o resultado ir ao log (o extra não aparecia no número nem no log) e até quando o teste de execução falhava; agora entram no resultado e só com a habilidade executada. O `combat_basic_attack` lia a tabela `ability_tier_config`, que nunca existiu; foi refeito com a conta da Comum nível 1, idempotência, alvo conferido no mesmo combate e **1x por turno** (regra escolhida como padrão; mude no patch se quiser outra).
(2) **Ataque básico no front:** o botão chamava `combat_use_ability` sem habilidade (sempre dava erro); agora chama `combat_basic_attack` e mostra "usado neste turno".
(3) **VTT:** dados e Realtime saíram para `useVttData` — carga completa só ao abrir; tokens e sessão aplicam o próprio payload, cada ação em `battle_actions` atualiza só PV/PE e efeitos, tudo filtrado pelo combate ativo. Resultado: o **PV dos outros jogadores atualiza na hora** (antes só no próximo evento) e **todos veem os números flutuantes**, não só quem agiu (dano somado por alvo; cura em verde). O desempate de iniciativa usa a mesma ordem do servidor (bytes, `collate "C"`), então a seta e o "Encerrar meu turno" não divergem mais em empates. Tokens memoizados e mapa numa camada separada (arrastar não redesenha o mapa).
(4) **Mais leve:** `GradientText` anima só com CSS (sem JS por quadro e sem `backdrop-filter`), o que tira o `motion` (~98 kB) da Home; o overlay de dados carrega sob demanda e só abre canal com alguém logado (um canal por aba, antes um por rolagem); o fundo Topography virou arquivo à parte; o segundo client do Supabase nasce só ao criar ficha; o favicon caiu de 264 kB (2000 px) para 6 kB (128 px). JS da primeira visita: ~770 kB → ~596 kB.
(5) **Higiene:** removidos `reactions.ts` (catálogo que nada lia), tipos e funções sem uso (`ActionResult`, toasts do combate legado, `abilityTargeting`, `VttSlot`, `traitLabel`), CSS morto do combate antigo e os logs soltos da raiz; `App.tsx` com rotas condensadas; `npm audit fix` (20 → 8 vulnerabilidades). README corrigido (rolagens de dano já são do servidor) e com o teste de banco. Versão **2.2.0**.

### 07/12/2026 — Beta 2.3.0: VTT para celular, movimento fluido e ficha sem "usar"

Sem patch de banco.

(1) **Ficha:** saíram os botões de usar habilidade, gastar PE e curar. Cada habilidade mostra o custo e, **só com combate ativo**, o link "Usar na mesa de combate →". Habilidade agora só se usa no VTT.
(2) **Preparar combate (mestre):** aliados e inimigos são escolhidos pelo **retrato**. Tocar num aliado marca ou desmarca; tocar num inimigo soma uma cópia (contador e botão −). O seletor de mapa ficou sem o texto "16:9" e saíram linhas/colunas (o banco usa o padrão 20×12).
(3) **Movimento em tempo real:** enquanto arrasta, a posição vai por *broadcast* do Realtime (~30 por segundo, sem passar pelo banco). Quem assiste vê o token deslizar com uma interpolação de 90 ms. O banco grava só ao soltar. Antes eram ~2 s.
(4) **Seta de turno:** fica ancorada acima do anel do token (não entra mais no ícone no PC), mais grossa.
(5) **Celular:** jogador com o celular em pé vê "Gire o celular", com botão de tela cheia que tenta travar na horizontal (o botão de tela cheia também tenta). Na horizontal (`short:`, altura ≤ 500 px) o palco ocupa a tela toda e o HUD e o painel de ação ficam compactos. Tokens **15% maiores** em telas de toque.
(6) **Extras:** aviso "Sua vez!" com vibração; PV/PE em números no HUD; tocar no mapa vazio ou Esc fecha o painel; avisos do jogador sobre o mapa.
(7) **Home:** Aura igual aos outros cards (epíteto **"a plenitude"** e descrição curta), com cadeado no canto superior direito que explica "elemento restrito" ao passar o mouse ou tocar. Versão **2.3.0**.

### 08/12/2026 — Beta 2.4.0: fila de turnos, resumo com MVP e movimento só na vez

Requer `supabase/19_beta-2.4-mover-na-vez.sql`.

(1) **Tela de combate reorganizada (base: Star Rail):** à esquerda, a **fila de turnos** (quem age em cima e maior, com "sua vez"/"agindo"; os próximos com anel azul ou vermelho; marcador "R n" onde começa a próxima rodada; abatidos apagados; tocar num retrato dá um pulso no token). Topo direito: tela cheia/voltar e os inimigos. Base esquerda: o grupo, com o seu personagem maior e PV/PE em números, e quem age levemente erguido. Base direita: os botões do turno ("Encerrar meu turno"/"Próximo turno" e o dado de "Testar traço" num menu). Avisos no topo central. O cabeçalho do mestre perdeu a lista de nomes (a fila substitui).
(2) **Seta de turno acompanha o personagem:** durante o arraste (direto no DOM, sem re-render) e nos movimentos remotos (no ritmo de 90 ms do token).
(3) **Movimento só na vez:** o jogador só arrasta o próprio token no próprio turno; o mestre move qualquer um a qualquer hora. O servidor garante (patch 19: `vtt_move_token` confere a vez e o combate ativo; escrita direta em `battle_tokens` só pelo mestre). Se o servidor recusar, o token volta e aparece o aviso.
(4) **Resumo do fim do combate:** quando o mestre encerra, abre para todos um pop-up com o **MVP** (pontos = dano + cura × 1,5 + dano aguentado × 0,5 de quem terminou de pé), 3 destaques (**Maior dano**, **Maior golpe** e **Suporte** se houve cura, senão **Muralha**) e uma tabela por personagem (dano, dano/turno, cura, recebido, pontos). A conta é `src/lib/combatSummary.ts` (com teste), sobre o `battle_actions` do combate; os jogadores abrem quando a sessão some.
(5) **Desempenho:** token sem `shadowBlur`, `Konva.pixelRatio` limitado, HUD sem `backdrop-blur` sobre o canvas, números flutuantes subindo por CSS, telas pré-carregadas com o navegador ocioso (logado: painel, ficha e mesa; visitante: só o Login, para a Home seguir sem `motion`).
(6) **Anotado:** a **Quebra por fraqueza** com **escudos elementais** em `PROXIMOS-PASSOS.md` (muda regra, depende do Paulo). Versão **2.4.0**.

### 08/12/2026 — Beta 2.5.0: dano rebalanceado e habilidades com ícone

Requer `supabase/20_beta-2.5-dano-e-icones.sql` (antes de publicar o front: a tela pede a coluna `icon`).

(1) **Dano rebalanceado:** simulando as fórmulas do servidor, um golpe tirava 3–5% da vida e cada inimigo levava 20–60 golpes. Agora dano, cura e escudo das habilidades têm **potência x3** (`POTENCIA` no `diceEngine` e no patch 20). Referência (jogador nível 4, Ataque 2, contra marionete comum nível 5 de 850 PV): ~9 golpes comuns, ~4 especiais ou ~2 supremas; o jogador cai depois de ~10 golpes de marionete comum ou ~5 de elite. O **ataque básico** virou 60% da comum (antes dava o mesmo dano de graça) e passou a usar o multiplicador de tier do inimigo. Dano contínuo (% do PV) e partículas não mudaram.
(2) **Ícones:** ~70 ícones de RPG do game-icons.net (CC BY 3.0, via `react-icons/gi`; só os escolhidos entram no app) em `src/lib/abilityIcons.tsx`, por grupo (armas, elementos, magia, suporte, equipamento). O ícone fica em `abilities.icon` / `items.icon`; sem escolha, vale um padrão pelo tipo do efeito ou pelo espaço do item. O ícone ganha o **gradiente do elemento** (os mesmos da Home; prateado sem elemento), definido uma vez em `iconGradients.tsx`.
(3) **Editar (só mestre):** habilidades na ficha do jogador e na do inimigo (mesmo formulário, já preenchido; habilidades antigas sem definição viram estruturadas ao salvar) e itens (espaços de equipamento e bolsa, botão Editar).
(4) **Formulários mais limpos:** prévia com ícone e etiquetas no topo, seletor de ícones em grade, textos de explicação viraram dicas ao passar o mouse.
(5) **Etiquetas de efeito:** o texto "Dano · Atordoamento…" virou etiquetas com ícone e cor por tipo (dano, cura, escudo, fortalecimento, enfraquecimento, controle…), com os danos contínuos e as partículas na cor do elemento.
(6) **Combate:** o painel de ação mostra as habilidades em **grade de ícones** (nome curto e custo), com "Ponto vital" num botão único. Versão **2.5.0**.

### 08/12/2026 — Beta 2.6.0: efeitos nos cards e turno do mestre

Requer `supabase/21_beta-2.6-turno-do-mestre.sql`.
(1) **Token limpo:** a bolinha de partículas e os pontinhos de marca saíram do token. (2) **Cards:** inimigos com card maior (rola se forem muitos); partículas (ícone do elemento + número) e marcas (ícone tracejado) para todos; buffs, debuffs, condições e escudo só para o mestre, quem aplicou e o dono do alvo (`VttFx.tsx`). (3) **Avisos sobre o token:** nome da reação no gradiente do primeiro elemento (a marca consumida), escudo, buff/debuff e condição, além de dano e cura (+N). (4) **Regras:** até 2 ações por turno, o ataque básico conta (gatilho `battle_actions_limit`); só o mestre passa o turno (`combat_next_turn`). Versão **2.6.0**.

### 09/12/2026 — Beta 2.7.0: habilidades em área

Requer `supabase/22_beta-2.7-area.sql` (antes de publicar o front: a tela manda `p_extra_targets`).
(1) **Área:** campo "Alcance" no formulário (`definition.area`: pequena 7%, média 12%, grande 20% da largura do mapa, ou mapa todo). No VTT, ao escolher a habilidade abre um círculo no alvo; tocar no mapa ou num token move o centro; "Lançar" manda o principal + extras. Servidor: cada alvo recebe o valor cheio de dano/cura/escudo; condições, marcas e partículas valem para cada um; custo, recarga e ação contam uma vez. (2) **Teste de traço:** card único no topo (quem, traço, dados com o maior em destaque, modificador e total; crítico/falha). (3) **Inimigo:** ficha mostra Vida e Energia máximas (com o tier); no VTT o mestre vê PV e PE em números no card. Simulação (6 jogadores nv2–3 x Tanque elite + 2 marionetes nv3): vitória em ~3 rodadas, ~0,1 jogador caído. Versão **2.7.0**.

### 09/12/2026 — Beta 2.8.0: invocações

Requer `supabase/23_beta-2.8-invocacoes.sql` (o VTT funciona sem ele, mas o efeito e o ataque da invocação só passam com o patch).
(1) **Efeito "Invocação"** no criador de habilidades: nome (`definition.summonName`, até 40 letras), e duração; a **quantidade vem da qualidade + nível da habilidade** (`combat_summon_count` / `summonCount`: Comum 1 +1 a cada 5 níveis → 2; Especial 2 +1 a cada 4 → 4; Suprema 3 +1 a cada 3 → 6), sem campo manual em turnos do invocador; alvo sempre o próprio usuário. Prévia no formulário com o ícone e a força. (2) **No servidor:** cada unidade é um `battle_participants` com `summoner_participant_id` (fora da fila: `combat_current_participant` e `combat_next_turn` ignoram). PV = 20/35/50% do PV máximo do invocador; atributos = a mesma %; ataque padrão (`combat_summon_attack`) = ataque básico do invocador × 0,6/1,0/1,5, uma vez por unidade por turno do invocador, sem custo. Usar de novo a mesma habilidade substitui as unidades anteriores dela. Somem ao fim da duração, a 0 PV ou com o invocador a 0 PV (`combat_cleanup_summons`). Pode receber dano, cura e efeitos. Quem controla o invocador controla e move a unidade (na vez dele). (3) **No VTT:** token 25% menor com o ícone do nível (`GiRobotHelmet` / `GiMechaHead` / `GiCyborgFace`, borda prata/violeta/dourada, `summonToken.tsx`); fora dos cards e da fila; no painel de ação aparece "Ataque: <nome>" por unidade. Valores provisórios para calibrar com o Paulo. Testado em `tests/combat-sql-2.8.mjs` (cadeia 01→23). Versão **2.8.0**.

### 10/12/2026 — Beta 2.9.0: VTT no padrão HUD

Sem patch de banco. (1) **Correção:** o painel decide se o alvo é hostil pelo lado de quem age (`actorSide`), então o inimigo agora ataca elementalistas. (2) **HUD no VTT:** botões de cantos retos com borda violeta fina, palco com grade (`.vtt-stage-bg`), escolha de personagens em moldura com colchetes (`HudCorners`). (3) **Vez e alvo:** seta reta branca com glow (sem base), glow branco leve no token da vez (sem anel), mira de colchetes animada no alvo (`.vtt-reticle`). (4) **Avisos:** cura, escudo, buff e invocação aparecem 5 px abaixo do token (`.vtt-toast-below`); dano segue em cima. (5) **Card de ação horizontal:** preto 50% com colchetes, ao lado do grupo; mostra todas as habilidades prontas (as que não servem ao alvo ficam apagadas com o motivo); ataque básico, ponto vital, invocações e partículas à direita. (6) **Grupo numa linha:** com mais de 3 aliados ou card aberto, os outros viram retrato com barra de vida. Versão **2.9.0**.

### 10/12/2026 — Beta 3.0.0: Home enxuta, Codex completo e VTT com zona segura

Sem patch de banco. (1) **Home:** só a visão geral (Pandora explodiu em 2222; a campanha é em 2476, 254 anos depois), a lore da Temporada 1, o convite para o Codex e para jogar ou assistir no Discord (https://discord.gg/PkgYCgRQAc). O Livro tem "Me avise quando sair", que abre um aviso (sem notificação real por enquanto). Elementos e classes ficam só no Codex. (2) **Codex:** afinidade no lugar de "não existe magia" (todos nascem com uma; os elementos são energias da natureza e dos planetas); Aura raríssima, tida como mito, poder antigo e primordial. (3) **Lore da ficha:** salva sozinha (1,5 s após parar de digitar, ao sair do campo, ao trocar de aba e ao fechar). (4) **Tela cheia:** no Android entra no primeiro toque e tenta travar na horizontal; aviso piscando quando o celular está em pé fora da tela cheia. O iPhone não permite tela cheia nem travar a orientação no navegador (só como PWA). (5) **VTT:** zona segura (as caixas do HUD são medidas e nenhum token fica nem é solto embaixo delas); grade desenhada no Konva por cima do mapa, cinza clarinho em gradiente (`grid_cols`/`grid_rows`, padrão 16x9); áreas de toque maiores; a visão do mestre cabe na tela (1280x720 e celular deitado). Auditoria Playwright sem nenhum botão coberto ou fora da tela. Versão **3.0.0**.

### 14/12/2026 — Beta 3.1.0: turno global, troca de turno e miras

Requer `supabase/24_beta-3.1-turno-global-e-troca.sql` (antes do front: a tela chama `combat_swap_request`/`combat_swap_answer`).
(1) **Duração global:** todo "Próximo turno" do mestre desconta 1 turno de todos os efeitos (buff, debuff, marca, condição, partícula) e de todas as invocações, e toda condição de dano/cura paga 1 vez em qualquer alvo (`combat_condition_tick_all`). O passe que encerra o turno da aplicação não conta (gatilho `battle_effects_fresh` e coluna `summon_fresh`): "3 turnos" = os 3 passes seguintes. Recargas seguem por rodada. (2) **Troca de turno:** na sua vez, antes de agir, o jogador pede para trocar com um aliado (elementalista vivo) que ainda vai jogar na rodada; o aliado recebe um pop-up Sim/Não. Aceito, as iniciativas se trocam. Uma troca por rodada para cada envolvido; o pedido morre ao passar o turno (`battle_turn_swaps`, `VttTurnSwap.tsx`). (3) **Token:** um anel só — azul no aliado, vermelho do tier no inimigo (sem halo e sem arco de vida). (4) **Miras:** a do alvo pega a cor do anel (azul, vermelho comum/elite/boss); a da vez virou uma mira branca giratória (anel em 4 arcos + duas setas) no lugar da seta, visível para todos. (5) **Dados:** contagem de 0,45 s que crava o valor final (antes, mola de 1,3 s que se arrastava no fim); teste de inimigo não vai mais para a mesa (só o mestre vê).

Requer também `supabase/25_beta-3.1-controle-energia-e-fila.sql` e `supabase/26_beta-3.1-musica.sql` (Storage).
(6) **Controle de grupo** pelas flags do catálogo: **incapacitado** (petrificação, congelado, espasmo: não age nem se move), **preso** (enraizado — novo, Gaia — e imobilização: age, não se move), **silenciado** (silêncio e medo: só ataque básico). Fica até acabar ou alguém purificar. O efeito **Controle** das habilidades e a **Purificação** (remove debuffs e condições negativas; partículas e marcas ficam) passaram a funcionar no combate. Servidor barra no gatilho das ações e no `vtt_move_token`; a tela avisa e trava o arraste. (7) **Durações:** catálogo dura o dobro e o dano/cura por turno caiu pela metade (mesmo total por aplicação: sangramento 30% em 6 passes; veneno 64% em 8). Durações já salvas nas habilidades dobraram uma vez (`app_migrations`), limite 40. Partículas 6 passes. Invocação: a duração continua em "turnos do invocador" e vira passes x tamanho da fila (com 9 na fila, 3 turnos = 27 passes), então a marionete ataca nos 3 turnos do invocador. (8) **Recarga** segue por rodada: especial 1, **suprema 2** (antes 3). (9) **Energia:** inimigo não gasta PE (só recarga); efeito novo **Energia** restaura PE de outro aliado (metade da potência da cura); a cada rodada nova o elementalista vivo recupera **10% da energia e 3% da vida**. (10) **Fila:** quem está a 0 PV é pulado; entrar ou sair alguém no meio do combate não muda de quem é a vez (gatilho `battle_participants_keep_turn`). Jogador que fecha o VTT some para os outros (presença do Realtime) e volta ao reconectar no mesmo lugar; o mestre vê "fora da mesa: passe o turno". (11) **Música:** o mestre sobe as faixas pelo botão de nota no VTT; tocam só no combate, em ordem aleatória e iguais para todos (cada aparelho calcula faixa e ponto pela hora, embaralhando a cada volta da lista); volume e mudo de cada um (`VttMusic.tsx`). Testado em `tests/combat-sql-2.2.mjs` (cadeia até o 25). Versão **3.1.0**.

### 14/12/2026 — Beta 3.2.0: Lexus, Expresso e Códice

Requer `supabase/27_beta-3.2-lexus.sql`. (1) O elemento **Aura** passa a se chamar **Lexus** em tudo: site, fichas, habilidades, itens e combate (`particula_aura` virou `particula_lexus`; o validador de habilidades e a regra de `battle_effects.element` aceitam Lexus). (2) O primeiro grupo passa a se chamar **Expresso**. (3) **Codex** virou **Códice** (rota `/codice`; `/codex` redireciona). (4) Títulos das abas: Home, Códice, Livro, Entrar, Área do Player e Área do Mestre. Versão **3.2.0**.

### 14/12/2026 — Beta 3.3.0: Área do Player, Lores do Verso e mapa em 4K

Requer `supabase/28_beta-3.3-lores-do-verso.sql`.
(1) **Área do Player** (`/player/painel`, `PainelJogador.tsx`): menu no estilo do console do mestre, com a mesa de combate, a ficha e Lores do Verso. `/player` leva o jogador para lá (antes ia direto para a ficha). (2) **Lores do Verso** (`/player/lores`, também no console do mestre): a lore de cada ficha de jogador num carrossel 3D leve (só transform/opacity/filter; gira a cada 5 s, para com o mouse em cima ou com a história aberta; setas, pontos, teclado e deslize). Card com retrato no anel e borda no gradiente do elemento; tocar no do centro abre a história inteira. Selo dourado "Atualizado" quando um colega mexeu na lore hoje (`characters.lore_updated_at`, carimbado por gatilho). Como o jogador só lê a própria ficha, a lista vem de `verse_lores()` (security definer: nome, título, retrato, elemento e lore; NPCs fora). (3) **Mapa do VTT até 4K** (3840x2160, JPEG 85%; imagem menor não é esticada). Mapas antigos seguem em 1600x900 até serem reenviados. (4) **Preparar mesa:** botão Voltar. Versão **3.3.0**.

### 16/12/2026 — Beta 3.6.0: Skill Cut-in para inimigos e NPCs

Requer `supabase/32_beta-3.6-skill-cutin-inimigos.sql`. A galeria de Skill Cut-in (subir várias artes, escolher a que fica "Em uso", lixeira no canto) virou componente único (`CutinEditor`) e aparece na ficha de **inimigo** (novo) e nas fichas de **NPC** e de jogador (só o mestre envia). No VTT, a Suprema de um inimigo também sobe a arte escolhida; sem arte, usa o retrato. Arte recomendada: PNG 1024×1536 com fundo transparente, personagem virado para a esquerda e encostado na borda de baixo. Versão **3.6.0**.

### 16/12/2026 — Beta 3.5.0: reação, ficha rápida, dados livres, caneta e turno das invocações

Requer `supabase/30_beta-3.5-vtt-reacao-invocacoes-desenho.sql`. Pedidos dos players no VTT: (1) **Reação:** botão "Reagir" no canto inferior direito, 1x por rodada por personagem (o banco barra a segunda); aparece "X está reagindo!" para todos. O mestre reage pelos inimigos. (2) **Ficha rápida:** tocar num token fora da própria vez abre vida, energia e status; vida e energia em números para todos nos cards. (3) **Dados sempre disponíveis:** o jogador testa traço com o próprio personagem mesmo fora da vez; o resultado vai para a mesa pelo feed de dados. (4) **Caneta** no centro do topo: rastro livre que some em 3 s (broadcast `vtt-fx`, sem tabela); Esc sai da caneta. (5) **Turno provisório das invocações:** ao passar o turno de quem tem invocação viva, o servidor abre `summon_phase` (a fila não anda); só as invocações atacam (o dono controla) e o próximo passe segue a fila. (6) **Repetir ação:** personagem pode usar a mesma habilidade e o ataque básico mais de uma vez no turno (o limite é a energia; inimigos e invocações mantêm a recarga). (7) **Limite de ações por turno: 2 → 5.** (8) **Reações novas:** Supercondução (Élix+Glácis), Sobrecarga (Élix+Ignis), Tormenta (Élix+Galeo), Nevasca (Galeo+Glácis), Tufão (Galeo+Marine), Lamaçal (Granite+Marine), Magma (Granite+Ignis), Incêndio (Gaia+Ignis). **Lexus reage com todos** e dá buff de 2 turnos à equipe de quem disparou (Aurora Ígnea, Descarga Absoluta, Vendaval Estelar, Cristalização Prismática, Maré Luminosa, Fortitude Primordial, Florescência Divina, Eclipse Total). A reação aparece grande no alvo e num aviso no topo. (10) **Incapacitado:** congelado, petrificado, espasmo, imobilizado ou enraizado perde ação, reação e dados (cadeado vermelho); vale para aliados e inimigos. A reação Congelamento agora congela por 1 turno. (11) **Lores do Verso:** o selo "Atualizado" some depois que a pessoa abre a lore. (9) **Cards clicáveis:** qualquer um, a qualquer hora (mestre também), abre o card de inimigo ou aliado para ver vida, energia e penalidades com os turnos restantes. (12) **Fim de combate para todos:** o resumo (MVP e destaques) abre em qualquer página, com fundo borrado e botão "Voltar para a ficha" (`CombatEndHost`). (13) **Card do token:** tocar num token abre um card grande com vida, energia e status (os cards do HUD não abrem mais). (14) **Emotes** ao lado dos dados: emoji em cima do token para a mesa (3 seguidos, depois 20 s de recarga). (15) **Skill Cut-in (estilo Grand Chase):** Suprema escurece a tela, a arte entra pelo canto e o nome da habilidade aparece. Na ficha o mestre sobe várias artes de Skill Cut-in e escolhe uma, que vale para todas as Supremas (`31_beta-3.5-skill-cutin.sql`); sem arte, usa o retrato. (16) Números e avisos sobre os tokens em Syne seminegrito. Teste local: `tests/combat-sql-3.5.mjs`. Versão **3.5.0**.

### 15/12/2026 — Beta 3.4.0: Cinemáticas com revelação ao vivo

Requer `supabase/29_beta-3.4-cinematicas.sql`. (1) **Cinemáticas** (`/player/cinematicas`, card nos painéis do player e do mestre): o mestre cola o link de um vídeo do YouTube (não listado) e ela fica **oculta**. (2) **Revelar:** só o mestre; todo player logado recebe o convite em qualquer página (`CinemaHost` no App) e quem abrir o site no meio também vê. (3) **Watch party:** o mestre dá play, pausa e avança para todos; os players seguem sem controles (corrige atraso acima de 1,5 s; se o navegador bloquear o som, aparece "Toque para assistir"). Sincronia por broadcast do Realtime (`cinema-live`), sem gravar no banco. (4) **Encerrar e salvar:** vira **revelada** e fica para reassistir com os controles do YouTube. Versão **3.4.0**.

### 17/12/2026 — Beta 3.7.0: Mapa (só mestre)

Sem patch SQL. Nova seção **Mapa** no painel do mestre (tile 07, `/player/mestre/mapa`): carrossel dos destinos da temporada (mesma mecânica das Lores); só a Terra está liberada, os outros aparecem escurecidos com "?" e "Destino indisponível". A Terra abre o mapa planetário interativo (SVG + CSS, sem imagem): HUD, sonar, trilhas pontilhadas, regiões com curvas de nível, lista de SETORES, hover destaca e clique abre o painel do setor. Setores: Última Cidade /// Denali, Limiar do Artefato, Zona Morta Americana, Perímetro Nulo, Complexo Meridiam /// Cosmódromo. Para liberar aos jogadores depois: tirar o bloqueio `isMestre` em `MapaPlanetas.tsx` e pôr o atalho no `PainelJogador`. Versão **3.7.0**.

### 17/12/2026 — Beta 3.7.1: desempenho e mapa em tela cheia

Causa da lentidão: o fundo animado (`Topography`, canvas redesenhado a cada quadro) rodava atrás de todas as páginas; no mapa, o SVG com desfoque ainda era repintado inteiro a cada quadro por causa das animações dentro dele. Agora o fundo animado fica só na Home (`/`); as outras páginas usam um fundo estático neutro (`.site-bg-static`). O mapa da Terra abre em tela cheia (sobre a navbar, sem rolar a página), o SVG é estático e o sonar pulsa em camadas HTML só com transform/opacity: um pulso a cada 4,5 s (antes 3 s), sem a linha giratória e sem trilhas animadas. Ícones novos: torre futurista (Última Cidade), frasco de laboratório (Limiar do Artefato, Tabler), prédio em ruínas (Zona Morta Americana), muro rachado com escombros (Perímetro Nulo) e âncora (Complexo Meridiam, Tabler). Versão **3.7.1**.

## Beta 3.8.0
- Fundo novo estilo Destiny, estático (sem WebGL): azul-marinho na Home e cinza espacial nas outras páginas, com órbitas e grão. Saiu o Topography (React Bits).
- Menu do topo sem o vidro com filtro SVG (era o outro motivo do travamento). Teste: Home e Códice a 60 fps, sem quadros perdidos.
- Mapa do mestre virou "Navegador"; planetas com órrery geométrico em volta.

## Beta 3.8.1
- Fundo animado estilo Beyond Light: cinza espacial escuro com vinheta (área do player mais escura), anéis do órrery girando devagar como engrenagens, brilhos sutis passando pelos anéis e um risco de luz ocasional. Só transform/opacity (60 fps com GPU).

## Beta 3.9.0
- Fundo do site: NeonGlyphs (React Bits) a 75% de opacidade, render em meia resolução (dpr 0.5). Removidos o órrery animado, grão, vinheta e véu antigos.
- Navegador: planetas sem card, soltos sobre o fundo, mais espaçados; planeta = SignalOrb (React Bits) com as cores do destino; bloqueados mostram "Destino não determinado".
- Medido em GPU integrada AMD: ~58 fps estável na Home e no Códice.

## Beta 3.9.1
- Fundo NeonGlyphs plano e nítido: sem perspectiva (uma camada, sem inclinação/balanço), sem brilho/rastro/aberração, sem interação de mouse, opacidade 55%. Densidade 0.28 e brilho 2.2 para compensar o glow. 60 fps na GPU integrada.

## Beta 3.9.2
- Fundo 15% mais lento (speed 0.1275).
- Cards 20% mais escuros no site todo: neutral-900 -> #121212, neutral-950 -> #080808 (tailwind.config) e hex fixos (#141416, #171717, #111113, #0f0f11) escurecidos.
- Menus da área do player/mestre mais largos (max-w 96rem, px-4/sm:px-8): painéis, Navegador, Lores, Cinemáticas, Central de Dados, Inimigos, Elementalistas. Grades dos painéis em 3-4 colunas em telas grandes. Fichas mantêm a largura.

## Beta 4.0.0 (consolidação; pausa no site)
- Sem vinheta: NeonGlyphs com fade 0.
- Menus estilo console de jogo (GameMenu.tsx): cabeçalho grande com régua, painel da mesa de combate em destaque (2/3) + Minha ficha ao lado, blocos altos com índice, seta e barra de cor que acende no hover. Painel do mestre e do jogador.
- Navegador e Lores: carrossel some em degradê nas laterais (.carousel-fade) em vez de corte seco; títulos das páginas maiores e padronizados.

## Beta 4.0.1
- Menus revertidos para antes da mudança de contêineres (3.9.1): painéis do mestre/jogador, Inimigos, Elementalistas, Lores, Cinemáticas, Central de Dados. Mantidos: cards mais escuros, fundo mais lento, Navegador largo, degradê nos carrosséis.
- Mapa da Terra com a identidade do Navegador: fundo cinza-escuro do site, regiões em órrery geométrico (anéis, tracejado, losangos) no lugar das manchas ciano, HUD neutro e planeta em SignalOrb + órrery no cabeçalho.

## Beta 4.0.2
- Painel do mestre: "Minha ficha" entrou na grade de Gestão (duas colunas de 4).
- Mapa da Terra: silhuetas de terreno bem esmaecidas sob os setores (SVG fixo, contorno com ruído determinístico suavizado, curvas de nível internas). Ícones dos setores com traço mais fino.

## Beta 4.0.3
- Mapa da Terra: um terreno por setor, tamanhos calculados para não se tocarem e ficarem dentro da zona segura (330..1330 x 150..810), sem corte no topo/base. Grade suave (40u, 4,5%) sob os terrenos.

## Beta 4.0.4
- Mapa da Terra: litoral real do Alasca (Natural Earth 1:10m, cônica conforme, Denali sobre a Última Cidade) + curvas de nível do relevo (Cordilheira do Alasca, Brooks, Chugach), uma a cada 5 mais forte. Gerado por scripts/gerar-mapa-terra.mjs em src/lib/terraMap.ts; estático, sob linhas e ícones. Saíram os terrenos inventados.

## Beta 4.1.0
- Fundo do site público volta a ser o Topography (relevo, React Bits): reage ao mouse passando, sem efeito de clique. dpr 0.75 e 15 linhas para aliviar. Medido ~30 fps na GPU integrada AMD (mais pesado que o NeonGlyphs).
- Área do player: ShapeGrid (React Bits), grade quadrada em diagonal; só o clique reage (cascata), sem acender sob o mouse (prop nova hoverInteraction).
- NeonGlyphs removido.

## Beta 4.1.1
- Mapa da Terra em tela cheia: terreno (Natural Earth 1:10m + curvas de nível) gerado para -300..1940 x -200..1060 e SVG com overflow visível, então o Alasca preenche o fundo todo; HUD por cima.
- Setores reposicionados: Limiar do Artefato no norte (770,205), Zona Morta Americana no oeste perto da costa (540,420), Perímetro Nulo à direita (1160,460), Complexo Meridiam no porto da península (660,680). Última Cidade fica em Denali (820,430).

## Beta 4.1.2
- Mapa da Terra: Última Cidade mais ao centro do continente (870,410); Perímetro Nulo mais à direita (1240,450). Ícones dos setores 30% menores.
- Navegador (menu de planetas): ocupa a tela toda (sem limite de largura) e o carrossel fica centralizado na vertical.

## Beta 4.1.3
- Mapa da Terra: zonas (anéis) dos setores 30% menores; Complexo Meridiam em bege (#d6c4a1).

## Beta 4.1.4
- Navegador liberado para os jogadores: rota /player/navegador e atalho no menu do player (no lugar de Cinemáticas). Voltar leva ao painel certo (mestre ou player).
- Atalho de Cinemáticas oculto no menu do player (o convite de revelação ao vivo continua aparecendo para todos).

## Beta 4.2.0 (rodar supabase/33_beta-4.2-setores-do-mapa.sql)
- Mapa da Terra: sem os subtítulos (Denali, Cosmódromo). Ao clicar num setor sobe um card com a descrição do local e a frase de uma figura do mundo (Vladlena Altair, Clóvis Bray, Isla Mikhailovna, Thea Morgan). Mestre edita descrição e autor no próprio card (tabela map_sectors; antes do patch, mostra os textos padrão).
- Anéis dos setores giram bem devagar (sentidos alternados); ao selecionar, fazem meia volta elegante e seguem girando.

## Beta 4.2.1
- Anéis dos setores giram ~2x mais rápido (cerca de 65-75 s por volta) e o giro de seleção ficou mais ágil (700 ms).

## Beta 4.3.0 (rodar supabase/34_beta-4.3-locais-do-setor.sql)
- Mapa dentro do setor, piloto na Zona Morta Americana: no card do setor, "Entrar no setor" abre a cidade sob névoa. Locais: Terminal Boreal (chegada, já explorado), Hospital, Distrito Comercial e Estaleiro Orbital de Aluna (destino final).
- Três estados por local, trocados pelo mestre no card: oculto ("Região não explorada", olho riscado), localizado (nome, ícone e rota aparecem, a névoa continua) e explorado (a névoa abre e a descrição aparece). Muda ao vivo para quem está no mapa.
- O jogador só recebe o que descobriu (map_places_visible); os ids dos locais são neutros (p1..p4) para não entregar nada. O aviso ao vivo não leva conteúdo, só manda buscar de novo.
- Cidade inventada, gerada em código com semente fixa (src/lib/zonaMap.ts) e estática; as nuvens andam só por transform. Posições e rotas ficam nesse arquivo; nomes, ícones e textos no banco.
- Para outro setor ganhar mapa: incluir em COM_MAPA (MapaPlanetas.tsx), criar a cidade/posições dele e inserir os locais em map_places. Hoje SetorMapa usa sempre a cidade da Zona Morta. A névoa tem 4 buracos (--fog-0..3 no index.css); mais locais pedem mais variáveis.

## Beta 4.3.1
- Zona Morta: cenário refeito como foto de satélite (mar, rio, mata, parques, bairros, via expressa desabada e uma construção própria em cada local). Imagem WebP gerada por scripts/gerar-zona-morta.cjs (canvas, semente fixa) em src/assets/mapas; posições em src/lib/zonaMap.ts.
- Saíram as linhas de caminho e o contador de locais explorados. Localizado mostra só o nome e o ícone, com a névoa fechada.
- Nomes dos locais em Syne, menores e sem contorno. Névoa mais densa.

## Beta 4.3.2 (rodar de novo o patch 34, só para corrigir o nome)
- Zona Morta no estilo do mapa da Terra: fundo preto, linhas brancas, curvas de nível e sonar (anéis e pulso). Substitui a foto de satélite colorida; mesmo script.
- Destino final passa a se chamar Estaleiro Orbital de Alura e fica em terra firme (anel de lançamento, hangares e naves), não na beira do mar. Locais mais afastados entre si.

## Beta 4.4.0 (sem SQL novo)
- Navegador: clicar num setor com mapa entra direto na exploração. A frase do setor e o autor ficam no canto superior esquerdo, sob o nome (mestre edita ali mesmo). Setor sem mapa mostra o card com a frase e "Exploração deste local indisponível no momento".
- Setor pode ter mapa pronto e ainda fechado para jogadores: `liberado: false` em src/lib/setores.ts (o mestre entra, o jogador vê o aviso).
- Base reaproveitável: scripts/mapas/base.cjs (desenho) + um arquivo por setor; posições em src/lib/mapas/<id>.json; registro em src/lib/setores.ts. Passo a passo em COMO-CRIAR-MAPA.md. Névoa aceita até 6 locais por setor.
- Ícones refeitos: Estaleiro (nave sobre anel, no lugar do guindaste) e Perímetro Nulo (muro partido mais legível).

## Beta 4.4.1 (sem SQL novo)
- Navegador oculto para os jogadores (menu e link); o mestre continua vendo. Para reabrir: `NAVEGADOR_ABERTO = true` em src/lib/setores.ts.
- Invocações no mapa de combate: só a peça de tabuleiro (Comum = peão, Especial = bispo, Suprema = rainha), sem bolinha e sem contorno, no gradiente do elemento do invocador, com sombra leve e brilho. Setinha em cima: azul aliada, vermelha inimiga; a mira segue a mesma cor. Quem pode mover não mudou.
- O elemento do inimigo só é buscado se ele tiver invocação em campo.
- Zona Morta: névoa mais densa e quase 2x mais rápida. Mapa da Terra: anéis dos setores 20% menores.

## Beta 4.4.2 (sem SQL novo)
- Bússola animada (N, S, E, O) em todo mapa de setor, abaixo do botão Terra (src/components/mapa/Bussola.tsx). Norte = topo do mapa; a cor é a do setor.

## Beta 4.5.0 (rodar supabase/35_beta-4.5-pericias-com-buff.sql ANTES do deploy)
- Perícias: no formulário o mestre escolhe o tipo, Narrativa, Comum (+1), Especial (+2) ou Suprema (+3). Com bônus, abre a escolha do traço. Dá para editar as perícias que já existem (antes só remover).
- O buff é permanente e vale na ficha, nos testes e no combate (dano, cura, escudo, mitigação, invocações). Resistência aumenta o PV máximo e Intelecto o PE máximo. O PV/PE atual não sobe sozinho: usar o botão de restaurar.
- A soma fica em characters.skill_bonuses, mantida por trigger; não editar à mão. Regras de leitura em src/lib/skills.ts.
- Bônus de item continua valendo só nos testes de dados, não no combate (já era assim).

## Beta 4.6.0 (rodar supabase/36_beta-4.6-reacoes-extras.sql)
- Habilidades: efeito novo "Reações extras" (1 a 5 a mais por rodada, por 1 a 5 rodadas, contando a do uso; só para quem usa). Feito para a ultimate do Veigas (+3 por 2 rodadas), mas serve em qualquer habilidade.
- Renova a cada rodada e não acumula; usar de novo renova a duração. Caído ou incapacitado continua sem reagir.
- Na mesa, o botão Reagir mostra quantas restam (3/4) para quem tem o bônus. Sem o patch 36 o site segue com 1 reação por rodada.

## Beta 4.6.1 (sem SQL novo)
- Invocações: ícones novos no lugar das peças de xadrez (Comum = cabeça de mecha, Especial = capacete robótico, Suprema = máscara mecha), na ficha e na mesa. Cores e regras iguais.

## Beta 4.7.0 (rodar supabase/37_beta-4.7-reacao-com-acao-e-trocas.sql ANTES do deploy)
- Corrigido: habilidade com condição que baixa atributo (lentidão, corrosão, geada, gravidade...) dava erro "battle_effects_amount_ok".
- Reação: cada uma libera 1 ataque básico e 1 habilidade (Suprema travada), até o mestre passar o turno. Não conta no limite de 5 ações. O mestre escolhe quem reage (inimigos e aliados sem jogador).
- Invocações por uso: 2 + parte inteira de (nível - 1) / passo, com passo 4 (Comum), 3 (Especial) e 2 (Suprema). Usar de novo soma, até 6 por invocador; ao passar, saem as mais antigas.
- Troca de turno: quem ainda não jogou na rodada pode pedir a qualquer momento, pelo botão ou tocando no aliado. O aliado aceita ou recusa; cada um troca uma vez por rodada.

## Beta 4.7.1 (sem SQL novo)
- Mestre espectador: na vez de um personagem de jogador, o mestre só assiste (tocar num token abre a ficha rápida). "Assumir turno" age por ele, só naquela vez; "Soltar" volta a assistir. Inimigos e personagens sem jogador seguem com o mestre direto.
- Reação pelo mestre: botão "Reagir com ..." no card do token, além do menu Reagir. O leque de quem reage já abre mirando quem está na vez; tocar em outro token troca o alvo. Saiu no meio? "Continuar reação" retoma sem gastar outra.
- Corrigido: acabada a reação, os cliques do mestre passavam a agir como o jogador da vez, com o leque dele.

## Beta 4.8.0 (rodar supabase/38_beta-4.8-fila-metricas-energia.sql ANTES do deploy)
- Reações em fila: quem clica primeiro age primeiro. A vez passa ao usar o básico e a habilidade, ao tocar em "Concluir" ou se a pessoa cair/ficar incapacitada. A fila aparece no topo da mesa; o mestre pode tirar alguém dela. Uma reação aberta por pessoa; não dá para reagir na própria vez.
- Botão e aviso de reação em Syne, com raio de pontas retas.
- Jogador não altera mais PV nem PE na ficha (só barra de leitura; o banco também barra). Só o combate e o mestre mudam.
- Energia: cada rodada nova devolve 20% do máximo (antes 10%). Vida segue 3%.
- Métricas (/player/metricas): todo combate encerrado fica salvo com resultado, inimigos, rodadas, MVP e números. Todos leem; só o mestre exclui. Combates anteriores à 4.8 não entram.

## Beta 4.9.0 (rodar supabase/39_beta-4.9-revisao-do-combate.sql ANTES do deploy; exige o 38)

- Reação = turno compartilhado com fila. Quem reage entra no turno atual e já pode mover o token; o ataque básico e a habilidade (sem Suprema) seguem a ordem de clique. A vez passa ao usar os dois, ao Concluir, ou se a pessoa cair ou ficar sem ação. O dono da vez segue agindo. Elite reage 2x por rodada e Boss 3x. Num turno de inimigo, o mestre alterna entre ele e quem está na ponta da fila tocando no nome, no topo.
- Só petrificação, congelamento e atordoamento (novo) tiram a ação. Enraizado e imobilizado só prendem o token. Espasmo saiu do jogo (habilidade antiga que o cita só o ignora). Medo e silêncio deixam o ataque básico.
- Controle dura 1 turno do alvo (Controle de habilidade: até 2) e não renova. Quem sai de petrificação, congelamento, atordoamento, medo ou silêncio fica Firme: imune a eles até o fim do próximo turno.
- Tentar se soltar: d20 puro, precisa de 11, 1 vez por rodada. Comum e invocação −4 (30%), jogador e NPC aliado 0 (50%), Elite +2 (60%), Boss +6 (80%). Petrificado fora da vez gasta uma reação.
- Condições e escudo contam turnos de quem carrega ("t" na tela); buffs, debuffs e marcas contam passadas de vez ("p"). Dano contínuo: 1 acúmulo por uso, cai uma vez por turno do alvo, ignora a mitigação e respeita o escudo (menos Julgamento).
- Passaram a valer: fragilidade (+10% recebido), enfraquecimento (−10% causado), sobrecarga (+25% PE; no inimigo, +1 rodada de recarga), brasa (sem cura), maldição (meia cura), drenagem (cura metade), afogamento e eletrocução (dobram no Molhado), hipotermia, esmagamento e esporos (dano + atributo).
- Esquiva por Agilidade (3% por ponto, até 30%: metade do dano; preso não esquiva). Ponto vital e Suprema 1 vez por rodada. Quem caiu não age. Escudo dura 2 turnos.
- Invocações: a duração conta passadas de vez, como buff e debuff, só que mais longa (turnos da habilidade x tamanho da fila); o card do token mostra quantas faltam. Nascem em lugar livre; cura e dano por turno funcionam nelas.
- Teste: tests/combat-sql-4.9.mjs. Os testes 3.5, 4.7 e 4.8 ficaram presos ao patch 38.

## Beta 4.9.1 (rodar supabase/40_beta-4.9.1-condicoes-da-arma.sql ANTES do deploy; exige o 39)

- Condições da arma valem no combate: no ataque básico e em habilidade de dano, só com a arma equipada do personagem (invocação e inimigo não usam).
- Cada condição pega 1 vez por rodada em cada alvo. A arma renova a duração, mas não acumula; quem empilha é a habilidade.
- Qualidade soma no dano por turno: Raro +1%, Mítico +2%, Exótico +4%.
- As que prendem ou tiram a ação (enraizado, congelado, petrificação, atordoamento) têm 25% de chance; Firme resiste. As benéficas vão para quem usa a arma.
- Condição de elemento só vale se a arma for daquele elemento; trocar o elemento na ficha desmarca as do antigo. Condições e partículas só aparecem no formulário da arma, e o card mostra "No golpe: ...".
- Teste: tests/combat-sql-4.9.1.mjs.

## Beta 5.0.0 (rodar supabase/41_beta-5.0-custo-das-habilidades.sql ANTES do deploy; exige o 40)

- Custo em % do PE máximo: Suprema 45% (era 50%), Especial 22,5% (era 25%), Comum 9% (era 10%). Mesma proporção entre os tiers; o dano não mudou.
- Com 20% de PE por rodada, quem só usa Suprema solta 3 seguidas (antes 2).
- Preparação e Energia saíram do formulário de habilidade. As habilidades antigas que as usam continuam valendo.
- Teste: tests/combat-sql-5.0.mjs.

## Beta 5.0.1 (rodar supabase/42_beta-5.0.1-reacao-de-uma-acao.sql ANTES do deploy; exige o 41)

- Reação = UMA ação: ataque básico OU habilidade (sem Suprema). Usou, termina sozinha e a fila (ordem de clique) anda. Saiu o X do mestre; quem reagiu pode "Desistir". Passar o turno limpa a fila.
- Quem reagiu só move o token até usar a ação.
- A mesa ocupa 100% da aba para todos, mestre incluído; "Encerrar combate" foi para o topo direito.
- Mestre com personagem na mesa: botão "Jogar como <personagem>" / "Jogar como Mestre". Jogando, a tela é igual à de um jogador (sem controles de mestre). Como Mestre, o personagem dele é tratado como o de qualquer jogador.
- Teste: tests/combat-sql-5.0.1.mjs.

## Beta 5.0.2 (rodar supabase/43_beta-5.0.2-metricas.sql ANTES do deploy; exige o 42)

- MVP único: o mestre grava o resultado ao encerrar e todos (mesa, outras páginas e Métricas) leem esse mesmo registro. Antes cada navegador refazia a conta, e fora da mesa o RLS escondia a vida dos outros personagens.
- Pontos = dano + cura e escudo × 1,5 + dano recebido × 0,5 (só de quem terminou de pé). Dano de invocação e dano/cura por turno contam para quem usou; escudo conta o que segurou; o excesso do golpe final não conta. Empate: mais dano, depois ordem alfabética.
- Retratos no histórico vêm de combat_metric_portraits (também nos combates antigos). Os números dos combates antigos não foram recalculados.
- Teste: tests/combat-sql-5.0.2.mjs.

## Beta 5.0.3 (rodar supabase/44_beta-5.0.3-sem-esquiva.sql; exige o 43)

- Esquiva por Agilidade removida: o golpe causa sempre o dano cheio. O resto do combate não mudou.
- O deploy não depende do patch, mas a esquiva só some de verdade depois dele.
- Teste: tests/combat-sql-5.0.3.mjs.

## Beta 5.0.4 (sem SQL novo)

- Cinemática da ultimate: faixa de fundo na cor da ficha (gradiente do elemento; inimigos também), nome da habilidade em Syne e glitch curto na entrada e na saída.
- Cor própria de ficha em src/lib/sheetColors.ts, pelo primeiro nome do personagem. Veigas: vermelho escarlate na ficha, nas Lores e na ultimate. Ícones de habilidade, marcas e invocações seguem a cor do elemento.
- Especial de Natal combinado (ainda não construído): plano e mapa em "notas de atualização/natal/".

## Beta 5.1.0 (sem SQL novo)

- Declínio do Natal, primeira versão de teste em /player/natal (bloco 09 da Área do Mestre; jogador não acessa). O mestre escolhe Grinches e ajudantes entre as fichas e controla todos no mesmo aparelho. Nada é gravado no banco.
- Mapa todo em canvas, com linhas retas: peru queima e solta fumaça, aquecedor desligado esfria a casa, estrela some, renas fogem e presentes se espalham. Há apagão por ala, armários, alçapões, desmaio, prisão e minimapa.
- Código: src/lib/natal/ (mapa, motor e desenho), src/components/natal/NatalJogo.tsx e src/pages/player/Natal.tsx. Testes: src/lib/natal/motor.test.ts.
- Falta: partida com cada jogador no próprio aparelho (exige patch SQL 45 e Realtime). Música ficou de fora por decisão do mestre.

## Beta 5.1.1 (sem SQL novo)

- Declínio do Natal: botão Encerrar com confirmação, ícones dos objetivos maiores, relógio em Syne, nome no alto de cada cômodo e no minimapa (Casa de Máquinas virou Porão) e 1 a 3 móveis novos por cômodo.
- Grinches andam 10% mais rápido. Para a prisão continuar possível, o Grinch fica parado enquanto o seguram e escapa se apagar um dos ajudantes.
- Apagão escolhido pelo nome dos cômodos, não mais por letra.
- Só fichas de elementalistas (com login) podem ser Grinch; NPC só pode ser ajudante.

## Beta 5.2.0 (rodar supabase/45_beta-5.2-declinio-do-natal.sql)

- Declínio do Natal online: o mestre abre a partida e cada jogador entra pelo próprio aparelho, com o bloco "Declínio do Natal" que só aparece no painel enquanto há partida aberta. "Testar sozinho" continua e não precisa do patch.
- A partida roda no navegador do mestre, que precisa ficar com a página aberta. Se recarregar, ela continua de onde parou (salva a cada 3 s em natal_estados).
- Tela de preparação no desenho da preparação do combate, em fundo preto: times, duração (5, 10 ou 15 min) e regras.
- Regras novas: os Grinches vencem só com os 5 objetivos estragados ao mesmo tempo. Peru, aquecedor e estrela exigem dois ajudantes juntos por 8 s; renas e presentes voltam um por vez. Alerta de sabotagem com 5 s de atraso e visão dos ajudantes 25% menor.
- 12 esconderijos que ninguém abre (até 20 s, só sem ninguém olhando), disfarce de rena por 15 s, Grinch preso foge em 30 s e ajudante parado 15 s perto de um objetivo intacto cochila 5 s.
- Código: motor refeito em src/lib/natal/motor.ts, rede em rede.ts, preparação em src/components/natal/NatalSetup.tsx. Testes: motor.test.ts, atraso.test.ts e tests/natal-sql-5.2.mjs.
- Falta: testar em celulares de verdade com o Realtime e ajustar os tempos depois de uma partida de 2 contra 5.

## Beta 5.2.1 (sem SQL novo)

- Declínio do Natal com mais de uma conta de mestre (Veigas e Aurora): só o aparelho que abriu a partida roda ela. Outra conta de mestre entra como jogador, com a própria ficha. Antes as duas disputavam e uma travava em "aberta em outra aba".
- Quem está rodando fica anotado em natal_estados (dono e desde, dentro do estado). Recarregar a página mantém o comando.
- Se esse aparelho sumir por 6 s, outra conta de mestre vê "Continuar a partida por aqui" e retoma do último estado salvo (até 3 s antes). Se o primeiro voltar, entra como jogador.
- Conta com mais de uma ficha na partida troca entre as suas.

## Beta 5.2.2 (sem SQL novo)

- Som na cinemática da Suprema (src/assets/suprema.mp3), para a mesa toda, junto com a animação. Segue o volume e o mudo da trilha de cada aparelho. Para trocar o som, substitua o arquivo. Código: src/lib/somSuprema.ts.

## Beta 5.3.0 (sem SQL novo)

- Declínio do Natal, abertura de 13 s para todos no lugar da contagem: a mansão surge, as luzes piscam, tudo apaga e entram três falas. Quem roda a partida pode pular.
- Grinch agarrado se solta com 18 apertos de F (ou do botão) antes dos 3 s. Preso, vai para a prisão do Porão: foge em 30 s, cada F tira 0,2 s, ou o colega solta pela grade em 2,5 s.
- Cada Grinch tem 2 armadilhas por partida (tecla Q). Prendem o ajudante por 4 s; ele só as nota de perto.
- São 2 renas. Com feno na mão elas vêm até o ajudante, e o E entrega o feno. Seguem pelo caminho livre, sem atravessar parede.
- O saco agora é rasgado e os presentes ficam na sala; a dupla costura.
- Cada conserto exige material, que só aparece depois do estrago: ingredientes no freezer, chave de fenda na Oficina, estrela na gaveta do Quarto do Noel, feno no Estábulo, agulha e laço na Sala dos Presentes. Quem cai perde o que levava.
- Tempos: quebrar 3,5 s, consertar 4 s, religar a luz 1,8 s, acordar 2 s, desmaio 5 s.
- Som da Suprema com volume próprio: não segue mais o volume nem o mudo da trilha.
- O tsconfig.json da raiz só aponta para os outros: `npx tsc --noEmit -p .` não confere nada. Usar `npx tsc --noEmit -p tsconfig.app.json` (o build também confere).

## Beta 5.4.0 (sem SQL novo)

- Declínio do Natal: apagar a luz agora derruba a casa inteira, corredores também, e fica bem mais escuro para os ajudantes. Cada religada no Porão devolve só duas alas sorteadas, com o aviso "Energia parcial"; três religadas trazem tudo. O quadro de energia fica marcado no minimapa. Espera para apagar de novo: 40 s depois da última religada.
- Avisos saíram de baixo dos ícones e ficam no meio da tela: verde para o que ajuda a casa, vermelho para o que estraga. O alerta de sabotagem continua com 5 s de atraso.
- Cenário: ferramentas em pé na bancada da Oficina, segunda mesa de café no Salão da Árvore, flores no Jardim de Inverno, tapete verde no Quarto do Noel, tapete mais fino e mais uma estante na Biblioteca, piso de madeira e cenouras com folhas no Estábulo, peru menor com alface e tomate em volta e freezer maior e mais afastado na Cozinha. Retoques em pia, sofás, escrivaninha, feno, baias e bebedouro.

## Beta 5.4.1 (sem SQL novo)

- Menus do mestre e dos jogadores: "Navegador" virou "Destinos" e "Métricas" virou "Estatísticas". Os endereços das páginas (/player/navegador, /player/mestre/mapa e /player/metricas) e os nomes no código continuam os mesmos.

## Beta 5.5.0 (sem SQL novo)

- "Destinos 2.0" no menu do mestre (/player/mestre/destinos-2), só para o mestre. A tela Destinos antiga continua igual.
- O sistema solar numa tela só: Terra no centro, fenda espacial branca ao lado (ela ilumina os outros mundos), Júpiter e Saturno gigantes nos cantos e os demais espalhados, todos animados. Só a Terra abre; os outros mostram "Destino bloqueado".
- Todos os planetas e a fenda são desenhados num único canvas WebGL (src/components/destinos/ceu.ts). Só o que está na tela é desenhado, e a nitidez baixa sozinha em aparelho lento.
- Posição, tamanho, cores e bloqueio de cada mundo: lista MUNDOS em src/pages/player/Destinos2.tsx. Para liberar outro mundo falta criar o mapa dele: hoje o que está aberto leva sempre ao mapa da Terra.
- O Tailwind ignora src/lib/terraMap.ts (só coordenadas): ele travava o build.

## Beta 5.5.1 (sem SQL novo)

- O bloco "Declínio do Natal" saiu do menu dos jogadores, mesmo com partida aberta; quem tiver o endereço /player/natal ainda entra. Para voltar: NATAL_NO_MENU em src/pages/player/PainelJogador.tsx. No menu do mestre nada mudou, e "Destinos 2.0" continua só para ele.
- Destinos 2.0: fenda espacial 70% menor e mais perto da Terra (constante FENDA em Destinos2.tsx).

## Beta 5.5.2 (sem SQL novo)

- Destinos 2.0 mais leve, com o mesmo desenho. Em ceu.ts os sorteios do ruído saem prontos de uma textura 3D (antes eram recalculados em cada pixel) e os mundos são desenhados 30 vezes por segundo; só o realce do mouse usa a taxa cheia.
- Destinos2.tsx: os anéis tracejados giram como camada pronta, e o mapa da Terra só baixa 2,5 s depois de a tela abrir ou no clique.
- App.tsx: em /player/mestre/destinos-2 o menu e o fundo animado do site não são montados (rodavam escondidos atrás dos planetas).

## Beta 5.5.3 (sem SQL novo)

- Destinos 2.0: a Lua saiu dos destinos (no futuro ela estará dentro da fenda espacial), Mercúrio subiu e Titã entrou perto de Saturno, bloqueado. No celular em pé, Netuno subiu para o lugar da Lua.

## Beta 5.6.0 (sem SQL novo)

- Destinos: a tela do sistema solar (Destinos.tsx, antes Destinos2.tsx) substituiu o carrossel antigo em /player/mestre/mapa e /player/navegador; "Destinos 2.0" saiu do menu e o endereço antigo leva ao novo. MapaPlanetas.tsx guarda só o mapa da Terra. Para os jogadores continua fechado: NAVEGADOR_ABERTO em src/lib/setores.ts.
- Menu novo "Mini Jogos" (/player/mini-jogos, MiniJogos.tsx) para mestre e jogadores, com o Declínio do Natal dentro; jogo novo entra na lista JOGOS. O bloco avisa quando há partida de Natal aberta. O Natal saiu dos menus principais e o "Voltar" dele leva aos Mini Jogos.
- O bloco dos menus virou um componente só: src/components/MenuTile.tsx.

## Beta 5.7.0 (sem SQL novo)

- Voltar e Sair iguais no site inteiro: src/components/Voltar.tsx (`Voltar`, `Voltar sobre` para tela cheia e `Sair`). Regra: Voltar no canto de cima à esquerda, antes do título; Sair da conta à direita dos menus; dentro de partida (mesa de combate, Natal) a saída fica no painel do jogo. Sem destino, o Voltar leva ao menu de quem está logado.
- Ganharam Voltar: Minha ficha do jogador (não tinha), Criar ficha, "Nenhuma ficha"; Central de Dados (estava no pé), Elementalistas, NPCs e Inimigos (estavam à direita). Os mapas da Terra e do setor passaram o Voltar para a esquerda, como em Destinos. As páginas do painel usam o mesmo espaço no topo (py-16).
- Formulário de habilidade: sem legendas presas na borda das caixas; cada bloco tem título acima e cada campo, rótulo acima. Danos contínuos numa lista só, sem os subtítulos internos; no celular os nomes não quebram mais no meio.
- Mais leve: o fundo quadriculado da área do player desenha 30 vezes por segundo quando está parado (metade do trabalho de antes); clique e abertura seguem na taxa cheia.

## Beta 5.7.1 (sem SQL novo)

- Ficha com cor própria (hoje só o Veigas, em src/lib/sheetColors.ts): os ícones das habilidades usam o gradiente dela, e não o do elemento. GameIcon ganhou a opção `cores`.

## Beta 5.8.0 (rodar supabase/46_beta-5.8-menus-e-musica.sql)

- Chave no canto de cima à direita dos blocos do mestre: ligada, os jogadores veem; desligada, o bloco some do menu deles e a página não abre nem pelo link. Vale para Mesa de combate, Minha ficha, Lores do Verso, Destinos, Estatísticas, Mini Jogos e, dentro de Mini Jogos, o Declínio do Natal (submenu some junto com o menu de cima). Blocos sem chave são só do mestre. Fica gravado em menus_visiveis; o menu dos jogadores muda na hora.
- Menu novo para os jogadores: acrescentar a chave em PADRAO (src/lib/menus.ts), no patch e na rota (menu(...) em App.tsx). Sai a constante NAVEGADOR_ABERTO: Destinos agora é ligado pela chave.
- Combate, mestre: botões maiores e com fundo próprio, no computador e em tela cheia. "Assumir turno" e "Soltar controle" viraram botões cheios, assim como "Desistir" da reação; textos da barra de vez, da fila de reação e dos avisos subiram de tamanho. Em telas baixas (celular deitado) continuam compactos.
- Música do combate: não toca mais sozinha. O mestre aperta "Iniciar música" no botão de música; todos recebem o aviso "A música vai começar" com acesso ao volume e ao mudo, e ela entra com fade de 4,5 s. "Parar música" ou encerrar o combate cortam na hora. Cada combate começa em silêncio (battle_sessions.music_started_at).
- Sem o patch 46: menus como antes (Destinos escondido), chaves desativadas com aviso, e a música não inicia (o botão avisa).

## Beta 5.9.0 (sem patch novo; usa o 46)

- Menu do mestre reorganizado: Fichas, Destinos, Lores do Verso, Estatísticas, Cinemáticas e Mini Jogos (por último). Jogador: Minha ficha, Destinos, Lores, Estatísticas, Cinemáticas e Mini Jogos.
- Fichas (/player/mestre/fichas): Minha ficha, Elementalistas, Personagens do Mundo e Inimigos numa página só, tudo aberto, com atalhos no topo. A ficha do mestre sai da lista de elementalistas e não tem botão de excluir. As rotas antigas (/player/mestre/elementalistas, /npcs, /inimigos) levam à seção certa; o Voltar das fichas também. A chave do bloco Fichas vale para a "Minha ficha" dos jogadores.
- Cinemáticas ganhou chave (começa ligada) e entrou no menu dos jogadores. A mesa de combate perdeu a chave: sempre à mostra. A linha 'vtt' que ficou em menus_visiveis é ignorada.
- Central de Dados removida (página, rota e menu). As rolagens da ficha seguem aparecendo na tela de todos os logados, mas nada é gravado: publishRoll só transmite. A tabela dice_rolls ficou no banco com as rolagens antigas (o site não lê nem grava mais nela).
- Destinos baixa junto com as telas prováveis (ocioso, depois do login) e abre direto quando já está baixado. Com a rede lenta, entra "Carregando destinos" (planeta e órbita em CSS, aparece só depois de 250 ms).
- Menu do mestre não vaza mais em celular de 320 px (bloco com chave não encolhia).

## Beta 6.0.0 (sem patch novo)

- Marco da Beta 6: revisão do front-end, sem mudança de regra.
- Pré-carregamento: logo depois de entrar, o site baixa em segundo plano todas as telas de dentro (painéis, ficha, Destinos, mapa da Terra, mapa de setor, mesa, Fichas, Lores, Estatísticas, Cinemáticas, Objetivos, Mini Jogos, Natal, Códice e Livro), uma por vez e só com o navegador folgado. Respeita a economia de dados do celular.
- Destinos: o mergulho na Terra acelera suave e só apaga no fim; o mapa da Terra nasce de perto (zoom de chegada) e a troca espera o mapa estar baixado, sem o quadro preto que podia aparecer. O mapa começa a baixar ao passar o dedo/mouse na Terra.
- Setores: tocar num setor liberado faz o mapa avançar até o ponto tocado; o setor chega continuando o zoom. Tudo só com transform e opacity; desligado para quem pede menos movimento.
- Correção: no celular, os blocos do menu do jogador (e de Mini Jogos) vazavam da tela com texto longo.

## Beta 5.12.0 (rodar supabase/49_beta-5.12-ordem-dos-menus.sql)

- Área do Mestre: botão "Reorganizar" na Gestão. Toque num bloco e depois noutro para trocar os dois de lugar (no computador também dá para arrastar). A numeração (01, 02…) segue a posição e a ordem fica gravada em menus_visiveis.ordem.
- Área do Player: os blocos aparecem na mesma ordem que o mestre escolheu (renumerados entre os que estão à mostra). Muda na hora, pelo Realtime.
- Sem o patch 49, o botão não aparece e vale a ordem padrão de antes.

## Beta 5.11.0 (rodar supabase/48_beta-5.11-escudos-e-reacao-da-equipe.sql; antes o 47, se ainda não rodou)

- Escudo de inimigo (como a Resistência do Star Rail), definido na ficha do inimigo: Nenhum, Elemental ou Energia, com o valor (sugestão: 30% da vida; de 1 a 3x a vida).
  - Elemental: elemento do escudo e "quebra mais rápido com" (sugestão automática; nunca o próprio elemento). Fraqueza tira o dobro; o mesmo elemento não faz nada; ataque básico e outros elementos fazem o normal.
  - Energia (cinza): todo golpe faz 75% no escudo, de qualquer elemento.
  - Enquanto há escudo a vida fica protegida; o que sobra do golpe que quebra passa para a vida. A conta está no servidor (combat_damage_core); a habilidade passa o elemento do golpe.
  - A ficha nunca grava combinação incoerente: a tela monta a combinação inteira e o banco recusa o resto (regra enemies_shield_coerente).
  - Inimigo posto em combate nasce com o escudo cheio; mudar o escudo na ficha recarrega os ativos; o painel de Inimigos tem "Recarregar".
  - VTT: barra do escudo abaixo da vida no card do inimigo e no resumo (com a fraqueza), avisos "Quebra!", "Imune" e "Escudo −N", e aviso na mesa quando quebra.
- Reação por equipe (vale para os dois lados): por rodada, metade dos membros do lado (6 jogadores: 3). Quem reagiu numa rodada descansa na seguinte. Reagir custa 5% da energia máxima. Elite e Chefe continuam podendo reagir 2 e 3 vezes, dentro da cota. Reações extras de habilidade não gastam a cota nem o descanso.
- Fila de reação: os retratos de quem reagiu aparecem ao lado de quem está na vez, na fila de turnos, com anel amarelo, na ordem do clique (o da esquerda age primeiro). O mestre toca no retrato para alternar quem age e no × para encerrar; a mesa vê "Reação de X encerrada". A faixa do topo saiu.
- Teste: tests/combat-sql-5.11.mjs simula 400 tentativas de reação e 600 golpes no escudo e compara com a regra.

## Beta 5.10.0 (rodar supabase/47_beta-5.10-reacoes-curas-e-objetivos.sql)

- Reação no combate: "function public.combat_reaction_head(uuid) does not exist" ao agir na reação. A função da fila de reação faltava no banco do site (os patches 38 e 39 a criam; nenhum a apaga, então algum passo antigo não ficou). O patch 47 recria a função e a 99 passa a conferir.
- Cura de habilidade rebalanceada. Antes: a mesma conta do dano, até 200 dados pelo atributo e sem redução, então a cura simples curava centenas. Agora: base do tier (Comum 60, Especial 130, Suprema 300) x (1 + 20% por nível acima do 1) + atributo x 6 + até 6d10 pelo atributo; x2 no crítico. Inimigo Elite x1,25, Chefe x2. Germinação +50% e as condições que cortam cura continuam. Dano, escudo e energia não mudaram.
- Buff e debuff de habilidade no mesmo atributo somam (−1 e −1 = −2), até 3x o valor da habilidade; a duração fica a maior. Debuffs das reações (Congelado, Supercondução, Nevasca) e os buffs de Lexus continuam pelo maior.
- Número de dano no mapa: nasce acima da cabeça do token (não cobre mais o token nem a seta da vez), 1 px menor (29 px) e com um halo escuro, largo e esmaecido atrás para ler em qualquer mapa.
- Objetivos (menu novo, começa desligado): principal (dourado), secundário (roxo) e particular (azul), com responsáveis ou "Atribuir a todos" e os retratos. Mestre cria, edita, revela/esconde, conclui, marca falhou e exclui. Jogador só recebe o revelado; particular só chega a quem é responsável (função objetivos_lista no banco). A página atualiza para todos quando o mestre salva.

## Beta 6.0.1 (sem patch novo; precisa do 48 rodado)

- Revertidas as animações da 6.0.0 (o mestre não curtiu): mergulho de Destinos, chegada do mapa da Terra e entrada do setor voltaram a ser como na 5.12. O pré-carregamento e a correção dos blocos no celular ficaram.
- O endereço /player/mestre/mapa passou a respeitar a chave do menu Destinos (jogador entrava digitando o endereço).
- Inimigos sumidos da página Fichas: o patch 48 (colunas de escudo) não estava rodado no Supabase, e o banco recusava a lista inteira. A mesa de combate tem o mesmo pedido, então sem o 48 os inimigos também não aparecem lá. A lista agora mostra o erro (e avisa do patch 48) em vez de ficar vazia.

## Beta 6.0.2 (rodar supabase/50_beta-6.0.2-objetivos-todos-os-personagens.sql)

- Objetivos: a lista para atribuir responsáveis só trazia fichas de contas de jogador; as fichas ativas na conta do mestre ou sem dono ficavam de fora. A função objetivos_elenco agora traz todas as fichas ativas (como as outras telas). Nenhum objetivo existente muda.

## Beta 6.0.3 (sem patch novo)

- Declínio do Natal: o peru vai num prato com folhas de alface, rodelas de tomate e azeitonas em proporção, com garfo e faca ao lado. Saíram as flores do chão do Jardim de Inverno (ficaram as dos vasos). As ferramentas da bancada da Oficina ficaram na metade do tamanho, perto do tamanho real.
- Coerência: a bancada desenhava uma chave de fenda fixa mesmo depois de alguém pegá-la (ela é o item do conserto). No lugar ficou uma caixa de parafusos, e a chave de fenda só aparece como o item que se pega.

## Beta 6.0.4 (sem patch novo)

- Declínio do Natal, abertura: "O Natal estava indo muito bem…", "Mas a luz parece ter sido cortada…", "Eles estão aqui!". Depois dela, o papel ("Você é ajudante do Noel…" / "Você é um Grinch…") aparece grande no meio da tela.
- Nomes dos cômodos saíram do desenho do mapa: agora flutuam por cima de tudo, no meio de cada cômodo (mesma posição do minimapa), em caixa alta e 25% de opacidade. Não aparecem na abertura.
- Saiu a lista de quem está na partida do canto superior esquerdo (o mestre troca de personagem pelas teclas 1 a 9).
- Minimapa sem as cores das alas: mesmo desenho, fundo preto mais transparente; ala sem luz fica só mais escura.

## Beta 6.0.5 (sem patch novo)

- Declínio do Natal: saíram os nomes flutuando sobre o mapa (mapa limpo). Minimapa foi para o canto superior esquerdo e ficou 10% maior. Pinheiros da floresta em volta da casa não ficam mais cortados pela borda do quadro.

## Beta 6.0.6 (sem patch novo)

- Declínio do Natal: saíram os tomates e repolhos soltos da mesa da cozinha; a comida fica só no prato do peru.

## Beta 6.1.0 (rodar supabase/51_beta-6.1-destinos-v3.sql; configurar GROQ_API_KEY na Vercel)

- Menu novo **Destinos v3** (teste, começa desligado para os jogadores; chave destinos3). Destino > setor > subsetor, cada destino e setor com imagem de fundo própria cobrindo a tela (recortada em 16:9, bucket privado destinos-v3). O mestre cria destinos, toca no mapa para criar setores e subsetores, arrasta, escolhe ícone (20 opções) e cor (o subsetor herda a do setor), escreve a descrição do subsetor, sobe a imagem e revela. No setor, nuvens cobrem tudo menos os subsetores revelados. Jogador só recebe lugares revelados (com toda a cadeia acima revelada) e só consegue o link das imagens desses (função dv3_visivel, RLS na tabela dv3_locais e no Storage). No celular em pé a tela abre centrada nos marcadores e dá para arrastar.
- Formulário de habilidade: botão **Gerar nome e descrição com IA**. O site monta o que a habilidade faz e chama /api/habilidade (função da Vercel, chave GROQ_API_KEY só no servidor, modelo openai/gpt-oss-120b, só para quem está logado). Os números em negrito (turnos, buffs, debuffs, estados, danos contínuos) saem do formulário; se a IA mudar ou esquecer algum, ele entra no fim da descrição. Nome e descrição continuam editáveis. As fichas mostram os trechos **assim** em negrito.
- vercel.json: as rotas /api/ não vão mais para o index.html.

## Beta 6.1.1 (sem patch novo)

- IA das habilidades testada com a chave real (modelo openai/gpt-oss-120b): a marca elemental vira um trecho só em negrito ("marca de Glácis por 1 turno"), habilidade em área fala de todos os alvos da área, invocação "surge ao lado do usuário e luta junto", e a IA foi proibida de inventar comportamentos que não estão nas regras.

## Beta 6.6.0 (rodar supabase/54_beta-6.6-codice-descobertas-e-eventos.sql)

- Fundo quadriculado da área do jogador: sem o pulso no clique, só o brilho por onde o mouse passa (igual ao da home). No toque não há efeito.
- Códice com 6 arquivos, cada um com código, ícone e cor próprios: **Relatos** (ARQ-01, as antigas Crônicas), **Indivíduos** (ARQ-02, antigo Personagens do mundo), **Inimigos** (ARQ-03, por raça), **Locais** (ARQ-04), **Descobertas** (ARQ-05, por tipo: Anomalias, Fenômenos, Ciência, Tecnologia, Mistérios) e **Eventos** (ARQ-06, por era). Patch 54 libera as categorias descobertas e eventos no banco (o id de Indivíduos continua personagens).
- Entrada do Códice: os ícones giram devagar num anel. Mouse em cima (ou foco pelo teclado) para o giro e mostra o arquivo no centro; clique ou toque abre. Contador de novos em cada ícone.
- Grupos genéricos: raça, tipo e era usam a mesma tela (nome desconhecido até algo do grupo ser revelado). Grupos em ordem do menor "ordem" dos registros, então as eras saem em ordem cronológica. No editor, o campo do grupo sugere os já usados e, em Descobertas, os 5 tipos.
- Cada card traz o código do arquivo (ex.: ARQ-03·002); cards trancados com texto próprio por arquivo ("Sinal não decifrado", "Registro corrompido"...). Componente Cronicas virou Relatos.

## Beta 6.5.0 (rodar supabase/53_beta-6.5-codice.sql)

- Menu **Códice** no lugar de Lores do Verso (mesma chave "lores", então a visibilidade e a ordem que o mestre escolheu continuam). Rota /player/codice; /player/lores redireciona. O Códice da home continua igual, é outra página.
- Mesmo visual de carrossel das lores, passando para o lado entre as categorias: **Crônicas** (as antigas Lores do Verso), **Personagens do mundo**, **Inimigos** (divididos por raça) e **Locais**. Em Inimigos, primeiro as raças (com "X de Y unidades descobertas"), depois as unidades da raça.
- O mestre cria, edita, apaga e revela registros na própria tela (título, subtítulo, raça, texto, imagem, ordem, "Revelado para os jogadores"). A imagem é reduzida para WebP (até 1600 px) e vai para o bucket privado codice.
- Jogador vê o que não foi descoberto como card trancado ("???"), sem conteúdo: a função codice_lista só manda título, texto e imagem dos revelados, e o nome da raça só depois que alguma unidade dela foi revelada (antes aparece "Raça não identificada"). A imagem só abre se o registro estiver revelado (regra do Storage com codice_imagem_visivel). Revelado há menos de 2 dias leva o selo "Novo" (também contado na raça e na categoria).
- Carrossel virou componente (src/components/Carrossel.tsx), usado pelas Crônicas e pelo Códice. Teste do banco: tests/codice-sql-6.5.mjs.

## Beta 6.4.0 (sem patch novo)

- Ícones fora das habilidades passaram para o Lucide, a mesma biblioteca dos elementos e menus: regiões do mapa da Terra (prédios, frasco, ruínas, muro, âncora), locais dos setores (trem, hospital, comércio, foguete para o estaleiro orbital, olho riscado para oculto) e o raio de "Reagir" no VTT. Os desenhos à mão no estilo Tabler saíram.
- Setor: botão "Ver sem névoa" só para o mestre, ao lado de "Editar frase". Tira a névoa só na tela dele para avaliar o mapa; nada vai para o banco e os jogadores continuam com a névoa.
- Ícones das habilidades continuam do game-icons, com os mesmos ids. A lista foi de 71 para 269 (grupo novo Criaturas; marionete, golem, portais, teleporte, vórtice, laser, feixe, telepatia, garras, asas, armas de fogo e mais) e o seletor ganhou busca em português ou inglês. Os 198 novos ficam num pacote à parte (src/lib/abilityIconsExtra.tsx, desenhos copiados de react-icons/gi) que só baixa ao abrir o seletor ou quando uma habilidade usa um deles; o pacote principal continua com 54 KB.
- Limpeza: saíram as notas antigas (ROADMAP, NOVIDADES 1.4 a 3.6, pasta natal com geradores e prints), os testes de tela antigos (*-smoke.cjs), o SmoothScroll sem uso e a dependência lenis. Mensagens que pediam para rodar patch no Supabase viraram avisos normais.

## Beta 6.3.0 (sem patch novo)

- Zona Morta Americana com mapa novo: recorte real de Anchorage (Alasca) do OpenStreetMap, no estilo do mapa da Terra (litoral, mar escuro, curvas de nível e ruas em traço fino; parte das ruazinhas some, como cidade engolida pelo mato). Sem prédios, carros ou navios desenhados à mão. Crédito "© colaboradores do OpenStreetMap" no canto do setor.
- Imagem do setor: 1,1 MB → 285 KB (a pequena 390 → 120 KB). A imagem pequena dos setores liberados já baixa ao abrir o mapa da Terra.
- Névoa: ao explorar, abre em forma irregular (elipse e dois lóbulos fixos por local) com a borda bem esmaecida, em vez de um círculo perfeito.
- Método novo para mapas de cidade: scripts/mapas/cidade-osm.cjs (uma caixa de coordenadas por setor). O gerador antigo desenhado à mão (base.cjs e zona.cjs, 309 linhas) saiu. Guia atualizado em COMO-CRIAR-MAPA.md.

## Beta 6.2.0 (rodar supabase/52_beta-6.2-remove-destinos-v3-e-base-da-ia.sql)

- Destinos v3 removido (tela, menu, chave e, no banco, tabela, função e regras do patch 51; o arquivo 51 saiu do repositório). O bucket destinos-v3 fica vazio e pode ser apagado no painel do Supabase. Novos destinos voltam a ser feitos em código, como a Terra.
- IA das habilidades: botão no fim do formulário, antes de Salvar. Base de conhecimento em Markdown na tabela ia_conhecimento (chave habilidades): mundo, elementos, classes, moldes de nome em PT-BR no estilo de Star Rail/Destiny 2 (sem copiar nomes deles) e exemplos por elemento. O mestre edita o texto no Table Editor do Supabase; rodar o patch de novo não sobrescreve. A função lê a base (guarda 5 min), pede uma primeira frase narrativa curta e, se o nome sair igual a um exemplo do guia, pede outro. O atributo que escala não vai mais para a IA.
