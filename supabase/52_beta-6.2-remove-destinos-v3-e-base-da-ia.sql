-- Beta 6.2: (1) remove o Destinos v3 (teste do patch 51) do banco; (2) cria a base de conhecimento
-- da IA das habilidades, um texto em Markdown que a função /api/habilidade lê a cada pedido.
-- Pode rodar mais de uma vez. A base só é escrita na primeira vez: se o mestre editar o texto
-- (Table Editor > ia_conhecimento > habilidades), rodar de novo não sobrescreve.
begin;

-- 1. Destinos v3 fora.
drop policy if exists dv3_imagens_ler on storage.objects;
drop policy if exists dv3_imagens_enviar on storage.objects;
drop policy if exists dv3_imagens_trocar on storage.objects;
drop policy if exists dv3_imagens_apagar on storage.objects;
drop table if exists public.dv3_locais cascade;
drop function if exists public.dv3_visivel(uuid);
delete from public.menus_visiveis where chave = 'destinos3';
-- O bucket "destinos-v3" fica vazio e sem acesso; se quiser, apague em Storage no painel do Supabase.

-- 2. Base de conhecimento da IA.
create table if not exists public.ia_conhecimento (
  chave text primary key,
  texto text not null,
  atualizado_em timestamptz not null default now()
);
alter table public.ia_conhecimento enable row level security;
drop policy if exists ia_conhecimento_ler on public.ia_conhecimento;
create policy ia_conhecimento_ler on public.ia_conhecimento for select to authenticated using (true);
drop policy if exists ia_conhecimento_mestre on public.ia_conhecimento;
create policy ia_conhecimento_mestre on public.ia_conhecimento for all to authenticated using (public.is_mestre()) with check (public.is_mestre());
grant select, insert, update, delete on public.ia_conhecimento to authenticated;
revoke all on public.ia_conhecimento from anon;

insert into public.ia_conhecimento (chave, texto) values ('habilidades', $md$
# Declínio da Luz: guia para nomear e descrever habilidades

## O mundo
- Ficção científica sombria. A humanidade viveu uma Era Dourada de expansão pelo sistema solar.
- Em 2222, a Catástrofe de Pandora espalhou a Matéria Negra: colapso e corrupção. Duzentos anos depois resta a Última Cidade, de novo instável.
- Os Vigias Elementalistas nascem com afinidade a um elemento e o controlam por meio de tecnologia. Poder é energia, luz, circuito e matéria, nunca magia de fantasia medieval.
- Ameaças: os Profanos, a corrupção da Matéria Negra, O Observador.

## Elementos (use sempre o nome exato)
- Élix, o raio: poder e velocidade elétrica.
- Gaia, a natureza: preservação e crescimento.
- Galeo, o vento: liberdade e movimento.
- Glácis, o gelo: estabilidade e controle.
- Granite, a terra: solidez e resistência.
- Ignis, o fogo: poder bruto e transformação.
- Marine, a água: fluidez e adaptação.
- Umbra, a escuridão: mistério e ocultação.
- Lexus, a luz: raríssima, antiga e primordial.

## Classes
Velocista (ataques rápidos, elimina alvos), Sentinela (protege e resiste), Marionetista (controla o campo e os adversários), Suporte (fortalece aliados), Arcano (ciência avançada com manipulação elemental).

## Como nomear (sempre em português do Brasil)
O tom é o de jogos como Honkai: Star Rail, Destiny 2, Genshin e Warframe: nomes curtos, sonoros, com peso, que soam como um golpe especial. Nunca traduza nem copie nomes desses jogos; use só o estilo.
Moldes que funcionam:
- Substantivo forte + de + conceito: Lâmina de Aurora, Coroa de Estilhaços, Véu de Cinzas.
- Imagem + adjetivo: Trovão Partido, Maré Silente, Raiz Ancestral.
- Verbo no infinitivo ou imperativo dramático: Romper o Céu, Silenciar Estrelas, Ergam-se.
- Termo técnico do mundo + imagem: Protocolo Eclipse, Núcleo Rubro, Sinal Fantasma, Matriz Boreal.
- Uma palavra só, quando ela carrega o golpe: Cataclisma, Vigília, Ressonância.
Exemplos por elemento (inspiração, não repetir sempre):
- Élix: Descarga Rubra, Corrente Fantasma, Relâmpago Cativo, Pulso Voltaico.
- Gaia: Raiz Ancestral, Florescer Ferido, Seiva Rebelde, Jardim de Espinhos.
- Galeo: Corte do Vendaval, Asa Partida, Sopro Errante, Ciclone Mudo.
- Glácis: Inverno Cativo, Estilhaço Boreal, Prisão de Geada, Silêncio Branco.
- Granite: Muralha Viva, Punho Tectônico, Falha Profunda, Bastião de Basalto.
- Ignis: Coração de Brasa, Fornalha Rubra, Cinzas do Amanhã, Chama Insone.
- Marine: Maré Silente, Abismo Gentil, Correnteza Fria, Lágrima Profunda.
- Umbra: Véu da Noite, Passo Sem Sombra, Eclipse Mudo, Olhar do Vazio.
- Lexus: Aurora Primeva, Lâmina de Aurora, Clarão Ancestral, Luz que Resta.
Evite: nomes em inglês, nomes genéricos ("Ataque de Fogo"), trocadilhos, mais de 4 palavras.

## Como descrever
- 2 a 3 frases. A primeira é um toque narrativo curto (uma imagem do golpe, uma sensação); as outras dizem com clareza o que a habilidade faz: alvo, alcance, efeitos e duração.
- Narrativa pouca: uma imagem, não um conto.
- Nunca invente efeitos, números ou regras; os números vêm prontos em negrito.
$md$) on conflict (chave) do nothing;

commit;
