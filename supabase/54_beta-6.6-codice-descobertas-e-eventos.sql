-- Beta 6.6: o Códice ganha as categorias Descobertas (anomalias, fenômenos, ciência, tecnologia,
-- mistérios) e Eventos (a história, por era). O campo "grupo" guarda o tipo da descoberta e a era.
-- Pode rodar mais de uma vez. Não mexe em nenhum registro já criado.
begin;

alter table public.codice_registros drop constraint if exists codice_registros_categoria_check;
alter table public.codice_registros add constraint codice_registros_categoria_check
  check (categoria in ('personagens', 'inimigos', 'locais', 'descobertas', 'eventos'));

commit;
