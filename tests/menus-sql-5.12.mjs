// Teste da Beta 5.12 em Postgres local (PGlite, em memória). Não toca no Supabase.
// Uso: node tests/menus-sql-5.12.mjs . <pasta-temporária>/node_modules/@electric-sql/pglite
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const [root, pglitePath] = process.argv.slice(2)
const { PGlite } = await import(pathToFileURL(path.join(pglitePath, 'dist/index.js')).href)
const db = new PGlite()
const sql = (f) => fs.readFileSync(path.join(root, 'supabase', f), 'utf8')
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
  create publication supabase_realtime;
`)
for (const f of fs.readdirSync(path.join(root, 'supabase')).filter((f) => /^\d\d_.*\.sql$/.test(f) && f.slice(0, 2) <= '48' && !/storage|3.1-musica|^99/.test(f)).sort()) await db.exec(sql(f))
const PATCH = '49_beta-5.12-ordem-dos-menus.sql'
await db.exec(sql(PATCH))
const val = async (q) => Object.values((await db.query(q)).rows[0] ?? {})[0]
const M = '00000000-0000-4000-8000-000000000001', P = '00000000-0000-4000-8000-000000000002'
await db.exec(`insert into auth.users values ('${M}','m@x'),('${P}','p@x');
  insert into profiles(id, username, role) values ('${M}','Mestre','mestre'),('${P}','Aya','player')`)
const web = async (uid, q) => { await db.exec(`set test.uid = '${uid}'`); await db.exec('set role authenticated'); try { return await db.query(q) } finally { await db.exec('reset role') } }
// O mestre grava a ordem (como o site faz: upsert com todas as chaves).
await web(M, `insert into menus_visiveis (chave, visivel, ordem) values ('destinos', false, 1), ('ficha', true, 2), ('objetivos', false, 3)
  on conflict (chave) do update set visivel = excluded.visivel, ordem = excluded.ordem`)
// Ligar e desligar depois não apaga a ordem.
await web(M, `insert into menus_visiveis (chave, visivel) values ('destinos', true) on conflict (chave) do update set visivel = excluded.visivel`)
assert.equal(await val(`select ordem from menus_visiveis where chave = 'destinos'`), 1)
assert.equal(await val(`select visivel from menus_visiveis where chave = 'destinos'`), true)
// O jogador lê a ordem, mas não muda.
assert.deepEqual((await web(P, `select chave from menus_visiveis where ordem is not null order by ordem`)).rows.map((r) => r.chave), ['destinos', 'ficha', 'objetivos'])
await assert.rejects(web(P, `update menus_visiveis set ordem = 9 where chave = 'ficha'`).then(async () => { if (await val(`select ordem from menus_visiveis where chave = 'ficha'`) !== 2) throw new Error('mudou') ; throw new Error('row-level') }), /row-level|permission/)
// Reaplicar não mexe na ordem escolhida.
await db.exec(sql(PATCH))
assert.equal(await val(`select ordem from menus_visiveis where chave = 'objetivos'`), 3)
await db.exec(`create schema if not exists storage; create table if not exists storage.buckets (id text, public boolean)`)
const res = await db.exec(sql('99_verificar-instalacao.sql'))
assert.deepEqual(res[0].rows.filter((r) => r.status !== 'OK' && !/storage|bucket|música|musica/i.test(r.item)).map((r) => r.item), [])
assert.equal(res[0].rows.find((r) => r['#'] === '49')?.status, 'OK')
console.log('OK: ordem gravada pelo mestre, lida pelo jogador, reaplicável e 99 mostra o 49')
process.exit(0)
