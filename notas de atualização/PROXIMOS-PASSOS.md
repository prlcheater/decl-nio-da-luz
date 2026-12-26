# Próximos passos

Atualizado em 08/12/2026, com a 2.4.0. A referência de combate é **Honkai: Star Rail** (RPG de turnos consolidado), adaptada ao nosso VTT. Regra da casa: **o básico bem feito vale mais que enfeite**.

## Status das ideias

| Ideia | Situação |
|---|---|
| Resumo de fim de combate com MVP | ✅ Feito na 2.4 |
| Fila de turnos na tela (estilo Star Rail) | ✅ Feito na 2.4 (coluna à esquerda) |
| Mover token só na própria vez | ✅ Feito na 2.4 (patch 19) |
| **Quebra por fraqueza + escudos elementais** | ✅ Escudo feito na 5.11 (elemental com fraqueza ou de energia; sem volta automática, o mestre recarrega). Falta: efeito da quebra (atraso, dano extra) e escudo em camadas (seção 1) |
| **Reação com limite (nerf para os dois lados)** | ✅ Feito na 5.11: metade do lado por rodada, descanso de uma rodada, 5% da energia. Socorro com meio dano ficou de fora (seção 4) |
| Instalar o app no celular (PWA) | ❌ Descartado |
| **Padronizar todos os ícones (setores, fichas, habilidades)** | ✅ 6.4: mapa, setores e VTT no Lucide. Habilidades seguem no game-icons (decisão do Paulo: o grupo já está acostumado), com 269 ícones e busca (seção 5) |
| **Botão para tirar toda a névoa dos mapas (avaliação)** | ✅ 6.4: "Ver sem névoa", só na tela do mestre (seção 6) |
| Peso visual/sonoro em cada ação | ⏸️ Em dúvida: pode incomodar e não serve igual para todos. Se voltar, só como opção por jogador, desligada por padrão |

---

## 1. Quebra por fraqueza e escudos elementais (anotado para o futuro)

**No Star Rail** (*Weakness Break*, a mecânica mais elogiada pelas análises): cada inimigo mostra os elementos a que é fraco e uma barra de **Resistência** (*Toughness*). Só golpes de um elemento fraco desgastam a barra. Quando ela zera, o inimigo **quebra**: leva um dano extra, sofre um efeito ligado ao elemento que quebrou e é **empurrado para trás na fila**. Depois de um tempo a barra volta cheia.

**Como encaixa no Declínio da Luz:**

- **Fraqueza:** cada inimigo pode ter 1–2 elementos fracos (dos 8 comuns; Aura fica de fora ou vale como "fraqueza universal" — decidir). Ícones com o gradiente do elemento aparecem na lista de inimigos e no painel de ação.
- **Escudo elemental (barra de guarda):** um escudo com valor próprio, desenhado como uma barra branca/da cor do elemento por cima da barra de PV. Só dano do elemento fraco (habilidade com elemento, arma com elemento, estouro de partículas desse elemento) desgasta o escudo; o resto bate com dano reduzido enquanto o escudo existir.
  - Chefes podem ter **escudos em camadas** ou **trocar de fraqueza** a cada quebra (fase 2 do chefe).
  - Elites e chefes podem ter **escudo de um elemento** ("Escudo de Glácis"): só aquele elemento abre a guarda. Dá motivo para montar o grupo com elementos variados.
- **Quebra:** quando o escudo zera:
  1. Dano extra na hora (proporcional ao tier do inimigo).
  2. O inimigo **perde o próximo turno** (encaixa com a fila: o retrato dele desce, e a fila mostra isso).
  3. Um efeito por elemento, reaproveitando o catálogo de condições da 1.9 (ex.: Ignis → queimadura, Glácis → congelado, Élix → espasmo, Umbra → maldição).
  4. O escudo volta cheio no início do turno seguinte do inimigo (ou depois de N turnos — decidir).
- **Interação com o que já existe:** partículas de um elemento fraco podem desgastar mais o escudo ao serem executadas; marcas elementais e reações continuam iguais.

**O que precisa para fazer:**

- **Regras (Paulo):** quanto cada golpe desgasta; dano extra da quebra; quantos turnos o inimigo fica quebrado; se o escudo reduz dano não-fraco e quanto.
- **Banco:** em `enemies`, colunas `weaknesses text[]` e `shield_max int`; em `enemy_instances`, `shield_current int`. As RPCs `combat_use_ability` e `combat_basic_attack` desgastam o escudo e aplicam a quebra; `combat_next_turn` pula o turno do quebrado e recompõe o escudo. Os efeitos entram no `result` (para os números flutuantes e o resumo do combate).
- **Front:** ícones de fraqueza e barra de escudo no HUD de inimigos e no painel de ação; um número flutuante "QUEBRA!" no token; a fila mostrando o inimigo perdendo a vez; no resumo, um destaque "Quebrador" (quem mais quebrou escudos).
- **Ficha do inimigo (mestre):** escolher fraquezas e o valor do escudo.

## 2. Outras ideias do Star Rail para debater

Em ordem de custo: as primeiras são pequenas e não mudam regra.

1. **Detalhes do alvo no painel de ação** (*Target Details*): PV, efeitos ativos com **turnos restantes**, partículas e marcas no topo do painel. Barato.
2. **Números flutuantes com significado:** cores e tamanhos diferentes para dano, cura, crítico/ponto vital e dano contínuo. Barato.
3. **Prévia do dano** antes de confirmar: faixa estimada e efeitos ("+1 partícula de Élix"). Médio.
4. **Intenção do inimigo:** o mestre marca o alvo antes e uma seta vermelha aparece para os jogadores. Médio; dá tensão.
5. **Adiantar ou atrasar na fila** (*advance/delay*): habilidades que puxam um aliado para agir antes ou empurram um inimigo. **Muda regra.** Combina com a Quebra (o quebrado vai para trás).

## 3. Design fino e desempenho

Feito na 2.4: brilho do token sem `shadowBlur`, `Konva.pixelRatio` limitado (2 no PC, 1,5 no toque), HUD do VTT sem `backdrop-blur` (sobre o canvas ele era refeito a cada quadro do arraste), pré-carregamento das telas com o navegador ocioso e animações respeitando `prefers-reduced-motion`.

Ainda vale:
- Testar no Chrome com **CPU 4x mais lenta** e rede "Fast 3G", com 10+ tokens e mapa real.
- Revisar espaçamentos, raios e tamanhos de fonte do VTT e da ficha com uma escala só.
- Estados de carregamento com esqueleto em vez de tela vazia.
- Ficha: etiquetas curtas por habilidade ("Dano", "Aplica partícula", "Recarga 2", "Custo 68 PE") e barra de XP mais visível.

---

## 4. Reação: como está e o nerf para os dois lados (anotado em 22/12/2026)

**Como funciona hoje (5.10, patches 38, 39, 42 e 47):**
- Qualquer personagem fora da vez aperta **Reagir**, em qualquer turno (de aliado ou de inimigo). Invocação não reage; quem caiu ou está incapacitado também não.
- **Quantas:** 1 por rodada (inimigo Elite 2, Chefe 3). Habilidade do tipo "reações" dá extras por algumas rodadas.
- **Fila por ordem de clique.** Só a ponta da fila age; o dono da vez age livre, sem esperar a fila (turno compartilhado).
- **Uma ação por reação:** ataque básico **ou** habilidade (Comum ou Especial, nunca Suprema). Usou, a reação fecha sozinha e a fila anda. Antes da ação dá para mover o próprio token. Só mover: aperta "Desistir" para fechar.
- A fila aparece para todos no topo da mesa; o mestre pode agir pela ponta da fila.

**O que a ideia do Paulo já tem pronto:** fila por clique, uma vez por rodada, mover ou atacar ou habilidade sem Suprema, funcionar também na vez do inimigo.

**Pontos em aberto (gaps):**
1. **Salvar o aliado antes do golpe:** hoje o ataque do inimigo acontece na hora em que o mestre clica. Não existe "ataque anunciado" esperando a reação. Para B e C salvarem A, o mestre precisa anunciar o alvo e esperar a fila antes de confirmar. Opções: (a) regra de mesa: o mestre anuncia, conta até 5 e só então ataca; (b) botão "Anunciar ataque" que mostra o alvo marcado e abre uma janela curta de reação antes do golpe.
2. **Fila só para o mestre?** Se os jogadores não veem a fila, não sabem se já é a vez deles. Sugestão: o mestre vê a fila completa com um × para tirar alguém; o jogador vê só "você é o 2º".
3. **× do mestre:** hoje a reação fecha sozinha depois da ação. O × serve para quem travou a fila (só moveu, saiu da mesa) e mostra o aviso "Reação de Fulano encerrada".
4. **Mesa grande:** com 6 jogadores reagindo toda rodada, são até 6 ações extras por rodada, e o combate se arrasta.

**Como os jogos limitam ação fora da vez:**
- **Honkai: Star Rail:** não há reação livre. Agir fora da vez custa recurso: a Suprema entra a qualquer momento, mas só com a energia cheia. Os contra-ataques e ataques extras vêm de passivas com gatilho ("quando um aliado é atingido").
- **D&D 5e:** 1 reação por rodada, mas só com gatilho (ataque de oportunidade, magia Escudo). A reação é pequena: protege, não troca o rumo da luta.
- **Pathfinder 2e:** 3 ações e 1 reação, e a reação só existe para quem tem um talento com gatilho.
- **XCOM (Vigília):** para agir fora da vez, você gasta a ação do seu próprio turno.

**Sugestões de nerf, valendo para os dois lados:**
- **A. Reações da equipe (recomendada):** cada lado tem poucas reações por rodada, divididas entre todos. Jogadores: 2 por rodada para o grupo inteiro (3 com 5 ou mais jogadores). Inimigos: 1, mais 1 por Elite e 2 por Chefe. Quem clica primeiro usa. Isso corta o problema da mesa grande sem proibir ninguém.
- **B. Reação adianta o próximo turno:** quem reage perde 1 das 5 ações da próxima vez (como a Vigília). Reagir passa a ser uma escolha.
- **C. Custo de energia:** reagir custa 10% do PE (inimigo usa a recarga). Junto com a A, segura quem reage toda rodada.
- **D. Reação mais fraca:** na reação, o dano sai pela metade e cura, escudo, buff e purificação saem cheios. A reação vira socorro, não segundo turno.
- **E. Recarga:** quem reagiu só reage de novo depois de uma rodada inteira.

**Recomendação:** A com D, e o × do mestre com aviso. São regras simples de explicar, valem igual para jogadores e inimigos e cortam o combate longo. A B e a C ficam de reserva se ainda sobrar reação.

**Onde mexer quando decidir:** `combat_reaction_total` e `combat_open_reaction` (pool por lado), `combat_act_gate` (metade do dano na reação, via `is_reaction`), `combat_reaction_end` (× do mestre), Vtt.tsx (fila só do mestre, contador "Reações da equipe: 1/2", aviso de reação encerrada).

## 5. Padronizar os ícones (em estudo desde 25/12/2026)

**Problema:** o site mistura silhuetas cheias (game-icons, nas habilidades e itens) com contornos finos (Lucide, nos elementos e na interface) e desenhos à mão (estilo Tabler, no mapa e nos setores).

**Pesquisa (48 conceitos de RPG):**

| Biblioteca | Ícones | Cobertura | Estilo |
|---|---|---|---|
| game-icons | 4.040 | 48/48 | silhueta cheia, irregular (CC BY, exige crédito) |
| Tabler | 5.681 | 46/48 | contorno 24px, traço 2 (MIT) |
| Lucide | 2.212 | 44/48 | contorno 24px, traço 2 (ISC) |
| Material Symbols | 4.279 | 43/48 | contorno ou cheio, peso ajustável (Apache) |
| Phosphor | 1.512 | 38/48 | contorno, 6 pesos (MIT) |

- Nenhuma biblioteca de contorno tem: marionete, portal ou teleporte, lança, garra, asas, laser, corrente. Esses teriam de ser desenhados à mão, no mesmo traço.
- Ícones genéricos servem: hospital ou kit de primeiros socorros para cura de qualquer elemento, cérebro ou mão para manipulação, ímã para atração, ampulheta para tempo, risco biológico para veneno.

**Pontos em aberto (o Paulo está pensando):**
1. **Lucide + Tabler juntos:** usam a mesma grade e o mesmo traço, então se misturam sem quebrar o visual. Juntos, cobrem mais conceitos que cada um sozinho. Lucide segue na interface; Tabler completa as habilidades.
2. **Seletor de ícone com busca:** com milhares de ícones, a grade fixa de hoje (`ICON_GROUPS` em `src/lib/abilityIcons.tsx`) não basta. Ideia: um menu aberto na frente do formulário da habilidade ou do item, com campo de busca (por nome em português e por palavra-chave) e categorias. Atenção ao peso: carregar só os ícones da lista escolhida, ou carregar a lista só quando o seletor abrir, sem pôr o pacote inteiro na página.
3. **Marionetes:** já têm desenho próprio no VTT, em 3 níveis (simples, mediana e top). Elas precisam entrar na padronização sem perder a diferença entre os níveis. Conferir onde esse desenho é feito antes de decidir.
4. **Banco:** os ids salvos em `abilities.icon` e `items.icon` continuam valendo. Os ids antigos ganham um mapa para o ícone novo e os novos entram com prefixo da biblioteca (ex.: `tb:flame`, `lu:zap`). Sem patch SQL, a não ser que a lista de ícones vá para o banco.
5. **Antes de executar:** montar uma folha visual com cada ícone atual ao lado do proposto, marcando os que precisam ser desenhados.

## 6. Tirar toda a névoa dos mapas (anotado em 25/12/2026)

**Pedido:** uma opção para desfazer toda a névoa dos mapas gerados, para o Paulo avaliar o mapa inteiro e achar pontos de melhoria para a padronização.

**Ideia:** um botão só do mestre na tela do setor (e no mapa do planeta, se fizer sentido): "Ver sem névoa", que liga e desliga só na tela dele, sem gravar nada no banco e sem mostrar nada aos jogadores. A névoa continua decidida no banco, então os jogadores não recebem nada a mais.
