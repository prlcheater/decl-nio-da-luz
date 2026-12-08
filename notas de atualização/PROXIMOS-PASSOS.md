# Próximos passos

Atualizado em 08/12/2026, com a 2.4.0. A referência de combate é **Honkai: Star Rail** (RPG de turnos consolidado), adaptada ao nosso VTT. Regra da casa: **o básico bem feito vale mais que enfeite**.

## Status das ideias

| Ideia | Situação |
|---|---|
| Resumo de fim de combate com MVP | ✅ Feito na 2.4 |
| Fila de turnos na tela (estilo Star Rail) | ✅ Feito na 2.4 (coluna à esquerda) |
| Mover token só na própria vez | ✅ Feito na 2.4 (patch 19) |
| **Quebra por fraqueza + escudos elementais** | 📌 Anotado (seção 1). Muda regra: precisa do aval do Paulo |
| Instalar o app no celular (PWA) | ❌ Descartado |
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
