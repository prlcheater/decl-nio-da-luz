# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Dois públicos com o mesmo peso:
- **Jogadores da mesa:** entram para ver e editar a ficha, ler a lore (Lores do Verso), rolar dados e jogar o combate no VTT. Usam no PC e no celular deitado.
- **Visitantes novos:** chegam pela Home e pelo Códice para conhecer o mundo e decidir se querem jogar ou assistir às sessões no Discord.
- **Mestre:** gerencia fichas, NPCs, inimigos, combate e dados pela Área do Mestre.

## Product Purpose

Site do Declínio da Luz, RPG de mesa brasileiro de ficção científica. Junta a apresentação do mundo (Home, Códice, Livro) com a ferramenta de jogo (fichas, central de dados e combate por turnos online). Sucesso: quem chega entende o mundo e entra para jogar ou assistir; quem joga usa o site na sessão sem atrito.

## Positioning

Sistema e mundo autorais (elementos, afinidade, Lexus, Matéria Negra, a Última Cidade), com combate resolvido no servidor e feito para a mesa do próprio grupo.

## Operating Context

Sessões ao vivo com chamada no Discord (https://discord.gg/PkgYCgRQAc). Mestre e jogadores com o site aberto ao mesmo tempo; combate em tela cheia, muitas vezes no celular na horizontal.

## Capabilities and Constraints

- React + Vite + Tailwind + Supabase; deploy na Vercel a cada push na main.
- Rotas: Home, Códice (`/codice`), Livro, Login, Área do Player (painel, ficha, Lores do Verso, VTT) e Área do Mestre.
- Termos fixos: Elementalistas / Vigias Elementalistas, elementos (Élix, Gaia, Galeo, Glácis, Granite, Ignis, Marine, Umbra, Lexus), Expresso (grupo da Temporada 1), Códice.
- Não quebrar SEO (títulos, meta, sitemap), rotas nem o combate.

## Brand Commitments

- Manter as cores atuais, a identidade dos ícones (cada elemento com sua cor e gradiente) e o estilo futurista.
- Tipografia sem serifa, visual futurista (hoje Montserrat nos títulos e Syne no corpo).
- Textos em português do Brasil com acentuação correta.

## Evidence on Hand

Lore, temporadas, elementos e classes reais em `src/lib/gameData.ts` e no Códice. Não há depoimentos, números de jogadores nem prêmios: não inventar.

## Product Principles

- Um padrão visual consistente em todas as páginas.
- Legível primeiro, especialmente no celular e durante o combate.
- O mundo é o protagonista; a interface serve a ele.
- Nada de conteúdo inventado.
