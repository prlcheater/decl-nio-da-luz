-- Beta 5.0: habilidades mais baratas, na mesma proporção entre os tiers.
-- Suprema 50% -> 45% do PE máximo, Especial 25% -> 22,5%, Comum 10% -> 9%. O dano não muda.
-- Aplicar depois do 40. Pode rodar mais de uma vez (não mexe em fichas nem habilidades).
-- Se reaplicar qualquer patch de 15 a 38, rode o 39, o 40 e depois este.

begin;

do $$
declare
  v_oid oid; v_n int; v_def text;
  c_de constant text := $a$v_pct := case v_tier when 'especial' then 0.25 when 'suprema' then 0.5 else 0.1 end;$a$;
  c_para constant text := $b$v_pct := case v_tier when 'especial' then 0.225 when 'suprema' then 0.45 else 0.09 end;$b$;
begin
  if to_regprocedure('public.combat_weapon_conditions(uuid,uuid,uuid,boolean)') is null then
    raise exception 'Rode antes o patch 40.';
  end if;
  select count(*), min(p.oid::text)::oid into v_n, v_oid
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'combat_use_ability';
  if v_n <> 1 then raise exception 'Patch 41: esperava uma função combat_use_ability, achei %. Nada foi alterado.', v_n; end if;
  v_def := replace(pg_get_functiondef(v_oid), chr(13), '');
  if position(c_para in v_def) = 0 then
    if length(v_def) - length(replace(v_def, c_de, '')) <> length(c_de) then
      raise exception 'Patch 41: não reconheci o trecho do custo. Nada foi alterado.';
    end if;
    execute replace(v_def, c_de, c_para);
  end if;
end $$;

commit;
