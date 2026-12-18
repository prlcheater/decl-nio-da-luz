// Teste da Beta 4.3 (locais do setor com névoa) em Postgres local (PGlite, em memória). Não toca no Supabase.
// Uso: npm i --prefix <pasta-temporária> @electric-sql/pglite@0.2.17
//      node tests/map-sql-4.3.mjs . <pasta-temporária>/node_modules/@electric-sql/pglite
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const [root, pglitePath] = process.argv.slice(2)
const { PGlite } = await import(pathToFileURL(path.join(pglitePath, 'dist/index.js')).href)
const db = new PGlite()
const M = '00000000-0000-4000-8000-000000000001', P = '00000000-0000-4000-8000-000000000002'
const patch = fs.readFileSync(path.join(root, 'supabase/34_beta-4.3-locais-do-setor.sql'), 'utf8')

await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function public.is_mestre() returns boolean language sql stable as $$ select auth.uid() = '${M}' $$;
  grant usage on schema public, auth to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
`)
await db.exec(patch)
const as = (uid, role = 'authenticated') => db.exec(`reset role; set test.uid = '${uid}'; set role ${role}`)
const seen = async () => Object.fromEntries((await db.query(`select * from map_places_visible('terra:zona')`)).rows.map((r) => [r.id, r]))
const set = async (id, status) => { await as(M); await db.query(`update map_places set status = $2 where id = $1`, [id, status]); await as(P) }

await as(P)
let v = await seen()
assert.equal(Object.keys(v).length, 4)
assert.equal(v.p1.name, 'Terminal Boreal')
assert.deepEqual(v.p4, { id: 'p4', status: 'oculto', name: null, icon: null, description: null, author: null }, 'oculto não entrega nada')
assert.equal((await db.query(`select * from map_places`)).rows.length, 0, 'jogador não lê a tabela')
assert.equal((await db.query(`update map_places set status = 'explorado' returning id`)).rows.length, 0, 'jogador não revela')
await set('p4', 'localizado')
v = await seen()
assert.equal(v.p4.name, 'Estaleiro Orbital de Alura')
assert.equal(v.p4.description, null, 'localizado não entrega a descrição')
await set('p4', 'explorado')
assert.ok((await seen()).p4.description)
await set('p4', 'oculto')
assert.equal((await seen()).p4.name, null, 'dá para esconder de novo')
await as(M)
assert.ok((await seen()).p4.description, 'mestre vê tudo')
await db.query(`update map_places set name = 'Outro nome' where id = 'p2'`)
await db.query(`update map_places set name = 'Estaleiro Orbital de Aluna' where id = 'p4'`)
await db.exec('reset role')
await db.exec(patch)
await as(M)
assert.equal((await seen()).p2.name, 'Outro nome', 'rodar de novo não apaga edição')
assert.equal((await seen()).p4.name, 'Estaleiro Orbital de Alura', 'rodar de novo corrige o nome antigo')
await as('', 'anon')
await assert.rejects(seen(), /permission denied/)
console.log('OK: patch 34 aplica duas vezes; jogador só recebe o que descobriu; só o mestre revela')
