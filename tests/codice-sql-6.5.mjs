// Teste da Beta 6.5 (Códice) em Postgres local (PGlite, em memória). Não toca no Supabase.
// Uso: node tests/codice-sql-6.5.mjs . <pasta-temporária>/node_modules/@electric-sql/pglite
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
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean);
  create table storage.objects (bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated; grant select on storage.objects to authenticated;
`)
for (const f of fs.readdirSync(path.join(root, 'supabase')).filter((f) => /^\d\d_.*\.sql$/.test(f) && f.slice(0, 2) <= '52' && !/storage|3.1-musica|^99/.test(f)).sort()) await db.exec(sql(f))
const PATCH = '53_beta-6.5-codice.sql'
await db.exec(sql(PATCH))
const M = '00000000-0000-4000-8000-000000000001', P = '00000000-0000-4000-8000-000000000002'
await db.exec(`insert into auth.users values ('${M}','m@x'),('${P}','p@x');
  insert into profiles(id, username, role) values ('${M}','Mestre','mestre'),('${P}','Aya','player')`)
const web = async (uid, q) => { await db.exec(`set test.uid = '${uid}'`); await db.exec('set role authenticated'); try { return await db.query(q) } finally { await db.exec('reset role') } }
const lista = async (uid) => (await web(uid, 'select public.codice_lista() as l')).rows[0].l

await web(M, `insert into codice_registros (categoria, grupo, titulo, texto, imagem, revelado) values
  ('inimigos', 'Necrófagos', 'Unidade X', 'segredo X', 'a.webp', true),
  ('inimigos', 'Necrófagos', 'Unidade Y', 'segredo Y', 'b.webp', false),
  ('inimigos', 'Profanos', 'Unidade Z', 'segredo Z', 'c.webp', false)`)
await db.exec(`insert into storage.objects values ('codice','a.webp'),('codice','b.webp')`)

// Jogador: vê que os 3 existem, mas só o conteúdo do revelado; raça sem nada revelado fica sem nome.
const p = await lista(P)
assert.equal(p.length, 3)
assert.ok(!JSON.stringify(p).includes('segredo Y') && !JSON.stringify(p).includes('Profanos') && !JSON.stringify(p).includes('b.webp'))
assert.equal(p.find((r) => r.titulo === 'Unidade X').grupo, 'Necrófagos')
assert.ok(p.find((r) => r.titulo === 'Unidade X').revelado_em)
// Jogador não lê a tabela nem a imagem escondida; não escreve.
assert.equal((await web(P, 'select * from codice_registros')).rows.length, 0)
assert.deepEqual((await web(P, `select name from storage.objects`)).rows.map((r) => r.name), ['a.webp'])
await web(P, `update codice_registros set revelado = true`)
assert.equal((await lista(M)).filter((r) => r.revelado).length, 1)
// Mestre recebe tudo; esconder de novo limpa a data.
assert.ok(JSON.stringify(await lista(M)).includes('segredo Z'))
await web(M, `update codice_registros set revelado = false where titulo = 'Unidade X'`)
assert.equal((await lista(M)).find((r) => r.titulo === 'Unidade X').revelado_em, null)
// 6.6: Descobertas e Eventos entram; categoria inventada não.
await db.exec(sql('54_beta-6.6-codice-descobertas-e-eventos.sql'))
await web(M, `insert into codice_registros (categoria, grupo, titulo) values ('eventos', 'Era Dourada', 'A Queda'), ('descobertas', 'Anomalia', 'Matéria Negra')`)
await assert.rejects(web(M, `insert into codice_registros (categoria) values ('outra')`), /check/)
// Reaplicar não apaga nada.
await db.exec(sql(PATCH))
await db.exec(sql('54_beta-6.6-codice-descobertas-e-eventos.sql'))
assert.equal((await lista(M)).length, 5)
console.log('codice-sql-6.5 OK')
