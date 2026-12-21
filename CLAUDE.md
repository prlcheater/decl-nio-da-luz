# Declínio da Luz — instruções do projeto

Site de um RPG de mesa (React, Vite, TypeScript, Tailwind, Supabase). Responda em português, de forma curta.

- **Commit e push na main só com autorização explícita**, a cada vez. A Vercel publica a main sozinha.
- **Patches SQL** (`supabase/NN_*.sql`) são rodados à mão no Supabase pelo mestre, antes do deploy que depende deles. Precisam poder rodar mais de uma vez e nunca sobrescrever o que o mestre editou no site.
- O que o jogador ainda não descobriu não pode chegar ao navegador dele: esconda no banco (RLS ou função), não só na tela.
- O básico bem feito vale mais que enfeite. Animação só com `transform` e `opacity`; nada de efeito que trave.
- Fontes: Montserrat (`font-title`) e Syne (`font-body`).
- A cada entrega: subir a versão no `package.json` e no `package-lock.json` e registrar em `notas de atualização/MEMORIA.md`.
- Conferir antes de entregar: `npx tsc --noEmit -p .`, `npx eslint src`, `npm test`, `npm run build` e a tela no computador e no celular.
- **Criar ou alterar mapa de setor de Destinos (antigo Navegador):** siga `notas de atualização/COMO-CRIAR-MAPA.md`.
