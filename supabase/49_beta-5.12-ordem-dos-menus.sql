-- Beta 5.12: o mestre muda a ordem dos blocos do menu, e os jogadores veem na mesma ordem.
-- Aplicar depois do 46. Pode rodar mais de uma vez: não mexe numa ordem que o mestre já escolheu
-- nem nas chaves de mostrar/esconder.

begin;

do $$ begin
  if to_regclass('public.menus_visiveis') is null then raise exception 'Rode antes o patch 46.'; end if;
end $$;

-- Posição do bloco (1 = primeiro). Sem número, vale a ordem padrão do site.
alter table public.menus_visiveis add column if not exists ordem int;

commit;
