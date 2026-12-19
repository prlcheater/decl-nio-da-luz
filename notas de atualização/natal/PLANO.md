# Declínio do Natal — plano combinado em 18/12/2026

Especial de Natal: esconde-esconde com sabotagem, numa página própria, separado da mesa de combate. Sem turnos, habilidades nem 3D.

**Situação (5.1.0):** primeira versão em `/player/natal`, só para o mestre, que monta os times com as fichas e controla todos no mesmo aparelho. Falta jogar cada um no seu aparelho (precisa de SQL). Música fora por decisão do mestre.

## Mapa (aprovado)
O mapa do jogo é desenhado em código, com linhas retas e tudo interativo: planta em `src/lib/natal/mapa.ts`, desenho em `desenho.ts`, regras em `motor.ts`. `mansao-v2.webp` e `gerar.cjs` ficam como referência da versão detalhada.

Alas: A Cozinha e Sala de Jantar; B Biblioteca e Quarto do Noel; C Oficina, Salão da Árvore e Jardim de Inverno; D Estábulo e Porão; E Hall, Música e Sala dos Presentes.

## Lados
- **Grinches:** dois, sempre fichas de elementalistas (NPC não pode). Sem piloto automático. Todos sabem quem são.
- **Ajudantes do Noel:** os jogadores.

## Os 5 objetivos dos Grinches
1. Queimar a ceia (Cozinha, A) — desfaz assando outra
2. Desligar o aquecedor (Biblioteca, B) — religar. Enquanto isso, todos passam frio e os ajudantes andam 15% mais devagar
3. Roubar a estrela (Salão da Árvore, C) — pôr a reserva
4. Soltar as renas (Estábulo, D) — as três fogem pela casa; trazer de volta
5. Roubar os presentes (Sala dos Presentes, E) — três se espalham; recuperar

Grinches vencem com os 5 estragados ao mesmo tempo antes da meia-noite. Ajudantes vencem prendendo os dois ou segurando até o fim.

## Mecânicas (tempos são ponto de partida, ajustar no teste)
- Partida de 10 min. Sabotar: 6 s parado. Consertar demora mais do que sabotar.
- Apagar a luz de uma ala: sombra preta até religar no Porão. Não afeta os Grinches.
- Desmaiar um ajudante sozinho: um colega acorda em 4 s; sem ajuda, volta em 25 s. Ninguém é eliminado.
- Prender: dois ajudantes perto do Grinch por 3 s. Enquanto o seguram ele não anda; escapa se apagar um deles ou se o outro Grinch ajudar.
- Grinches andam 10% mais rápido, por serem poucos.
- Passagens só dos Grinches: alçapão da Cozinha ↔ Jardim de Inverno; guarda-roupa do Noel ↔ lareira da Música. Também se escondem em armários.
- Minimapa com o nome dos cômodos. Ajudantes veem só os ajudantes; Grinches veem todos. Sininho quando há Grinch perto.
- Fora da primeira versão: minijogos e outros mapas.

## Técnica
- Tokens com a foto atual da ficha (o mestre troca por uma engraçada e depois volta) e gorro: verde para Grinch, vermelho para ajudante.
- Movimento por toque no destino, uma mensagem por toque: arrastar com todos ao mesmo tempo passaria do limite do Supabase Realtime.
- A escuridão é visual; aceito por ser brincadeira entre amigos.

## Falta definir
Quem joga de cada lado (acessos), quantos ajudantes, dia da sessão, e se alguém usa celular.
