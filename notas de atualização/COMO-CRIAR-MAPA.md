# Como criar o mapa de um setor (Navegador)

Modelo pronto: Zona Morta Americana (`zona`). Os mapas novos seguem o mesmo visual e as mesmas regras.

## O que o mestre informa

1. O setor e como é o lugar visto de cima (cidade, base isolada, porto...).
2. Os locais: nome, uma frase de descrição e qual já começa explorado. De 1 a 6; 4 funciona bem.
3. O que fica perto do quê, se importar (ex.: "o destino final fica ao norte").
4. Se já abre para os jogadores ou só para o mestre por enquanto.

Não invente lore além disso: textos provisórios são curtos e avisados como provisórios.

## Regras de visual

- Fundo preto, linhas brancas e cinza, curvas de nível, sonar por cima. Nenhuma cor no cenário: a cor do setor aparece só nos ícones e marcações.
- Detalhe de vista aérea: cada local tem uma construção própria, reconhecível quando a névoa abre.
- Névoa densa: dá para perceber a forma do lugar, não o conteúdo.
- Nomes em Syne, pequenos e sem contorno. Sem linhas de caminho e sem contador de progresso.
- Locais bem afastados entre si (na Zona Morta, pelo menos 370 unidades entre vizinhos).
- O cenário é uma imagem pronta. Nada dentro dele anima.

## Regras de funcionamento

- A bússola entra sozinha em todo setor, no canto superior direito. O norte é o topo do mapa: posicione os locais pensando nisso e não coloque nenhum embaixo dela.
- Clicar no setor entra direto. A frase do setor e o autor ficam no canto superior esquerdo, sob o nome, em cinza claro; o mestre edita ali.
- Estados de cada local: **oculto** ("Região não explorada", olho riscado), **localizado** (nome e ícone, névoa fechada) e **explorado** (névoa abre, descrição aparece).
- Setor sem mapa, ou com `liberado: false` para o jogador: card com a frase e "Exploração deste local indisponível no momento."
- Ids dos locais são neutros (`p1`, `p2`...): eles chegam ao jogador mesmo ocultos. Nome, ícone e texto ficam só no banco.

## Passo a passo

O `<id>` é o mesmo de `REGIONS` em `MapaPlanetas.tsx`: `cidade`, `artefato`, `zona`, `nulo`, `meridiam`.

1. **Posições:** `src/lib/mapas/<id>.json`, copiando o de `zona`.
   - `view`: recorte que sempre cabe na tela (800 x 850). Os locais ficam dentro dele, longe das bordas e do canto superior esquerdo, onde fica a frase.
   - `world`: área da imagem, maior que o recorte (2240 x 1840), para preencher telas largas e celulares.
   - `spots`: posição e `open`, o raio que a névoa abre (150 a 225).
2. **Cenário:** `scripts/mapas/<id>.cjs`, chamando `gerar('<id>', semente, cena)`.
   - A base (`scripts/mapas/base.cjs`) já traz: relevo (`level`), traço (`line`, `ink`), `building`, `slab`, `parking`, `car`, `ship`, `ring`, ruído e saída. Se faltar uma peça útil para outros mapas, crie na base.
   - Ordem: `ground` → construções → locais → árvores → `return output()`.
   - Lugar simples não precisa de bairros, rio nem via expressa: relevo e as construções dos locais bastam.
   - A função da cena roda no navegador: não usa `require` nem variáveis de fora.
   - Gerar: `PLAYWRIGHT_MODULE=<pasta>/node_modules/playwright node scripts/mapas/<id>.cjs`. Olhe a imagem antes de seguir. Alvo: até 1,2 MB a grande.
   - Mexeu na base? Gere a Zona Morta de novo: ela precisa sair idêntica (`git status` sem mudança nas imagens).
3. **Registro:** importar o JSON e as duas imagens em `src/lib/setores.ts` e incluir em `SETORES`. Use `liberado: false` enquanto só o mestre puder entrar.
4. **Ícones:** em `ICONS` de `src/pages/player/SetorMapa.tsx`, grade 24 x 24, estilo Tabler Icons. Olhe ampliado e no tamanho real.
5. **Banco:** um patch novo só com o `insert` dos locais em `map_places` (`sector` = `'terra:<id>'`), com `on conflict (sector, id) do nothing`. Tabela e função já existem (patch 34). Atualize `supabase/00_LEIA-ME.md`.
6. **Conferir:** estados oculto, localizado e explorado, como mestre e como jogador, no computador e no celular.

Mais de 6 locais: acrescente `--fog-6` em diante em `src/index.css` (as `@property` e a `transition` de `.nevoa`).
