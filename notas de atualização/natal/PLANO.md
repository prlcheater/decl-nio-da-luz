# Declínio do Natal — plano combinado em 18/12/2026

Especial de Natal: esconde-esconde com sabotagem, numa página própria, separado da mesa de combate. Sem turnos, habilidades nem 3D.

**Situação (5.2.0):** joga-se online, cada um no seu aparelho (patch 45), ou sozinho no aparelho do mestre para testar. Falta testar em celulares de verdade e ajustar os tempos. Música fora por decisão do mestre.

## Mapa (aprovado)
O mapa do jogo é desenhado em código, com linhas retas e tudo interativo: planta em `src/lib/natal/mapa.ts`, desenho em `desenho.ts`, regras em `motor.ts`. `mansao-v2.webp` e `gerar.cjs` ficam como referência da versão detalhada.

Alas: A Cozinha e Sala de Jantar; B Biblioteca e Quarto do Noel; C Oficina, Salão da Árvore e Jardim de Inverno; D Estábulo e Porão; E Hall, Música e Sala dos Presentes.

## Lados
- **Grinches:** dois, sempre fichas de elementalistas (NPC não pode). Sem piloto automático. Todos sabem quem são.
- **Ajudantes do Noel:** cinco previstos; NPC pode.

## Os 5 objetivos dos Grinches
1. Queimar a ceia (Cozinha, A) — desfaz assando outra
2. Desligar o aquecedor (Biblioteca, B) — religar. Enquanto isso, todos passam frio e os ajudantes andam 15% mais devagar
3. Roubar a estrela (Salão da Árvore, C) — pôr a reserva
4. Soltar as renas (Estábulo, D) — as três fogem pela casa; trazer de volta
5. Roubar os presentes (Sala dos Presentes, E) — três se espalham; recuperar

Grinches vencem com os 5 estragados ao mesmo tempo antes da meia-noite. Ajudantes vencem prendendo os dois ou segurando até o fim.

## Mecânicas (tempos são ponto de partida, ajustar no teste)
- Partida de 10 min. Sabotar: 6 s parado. O alerta chega aos ajudantes 5 s depois.
- Consertar peru, aquecedor e estrela: dois ajudantes juntos por 8 s; para se um sair. Renas e presentes: cada ajudante leva um por vez, são três.
- Apagar a luz: derruba a casa inteira, corredores também, e fica quase tudo preto para os ajudantes. Cada religada no Porão (1,8 s) devolve duas alas sorteadas; são três para voltar tudo. Os Grinches podem apagar de novo 40 s depois da última religada, mesmo com a energia parcial. Não afeta a visão deles.
- Apagar um ajudante: desmaia 20 s, ou até um colega acordar em 4 s. Cada Grinch espera 35 s para repetir. Ninguém é eliminado.
- Prender: dois ajudantes perto do Grinch por 3 s. Enquanto o seguram ele não anda; escapa se apagar um deles. Preso, foge sozinho em 30 s ou antes com o outro Grinch.
- Grinches andam 10% mais rápido, por serem poucos. Ajudantes enxergam cerca de metade da distância deles.
- 12 esconderijos que ninguém abre: até 20 s, só entra sem ajudante olhando, e o lugar descansa 20 s. Balança de leve com alguém perto.
- Disfarce de rena: 15 s, só com rena solta.
- Cochilo: ajudante parado 15 s na sala de um objetivo intacto dorme 5 s.
- Passagens só dos Grinches: alçapão da Cozinha ↔ Jardim de Inverno; guarda-roupa do Noel ↔ lareira da Música.
- Minimapa com o nome dos cômodos. Ajudantes veem só os ajudantes; Grinches veem todos. Sininho só com Grinch muito perto, e não denuncia escondido nem disfarçado.
- Descartado: barra de progresso dos Grinches. Fora da primeira versão: minijogos e outros mapas.

## Técnica
- Tokens com a foto atual da ficha (o mestre troca por uma engraçada e depois volta) e gorro: verde para Grinch, vermelho para ajudante.
- Movimento por toque no destino ou teclado, uma mensagem por ordem: arrastar com todos ao mesmo tempo passaria do limite do Supabase Realtime.
- O navegador do mestre roda a partida e manda retratos; os outros aparelhos mandam ordens e espelham (`rede.ts`).
- A escuridão é visual; aceito por ser brincadeira entre amigos.

## Falta definir
Quem joga de cada lado e o dia da sessão. Celular é muito provável.
