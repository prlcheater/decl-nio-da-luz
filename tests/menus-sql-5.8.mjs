// Teste da Beta 5.8 (menus visíveis e música do combate) em Postgres local (PGlite, em memória). Não toca no Supabase.
// Uso: npm i --prefix <pasta-temporária> @electric-sql/pglite@0.2.17
//      node tests/menus-sql-5.8.mjs . <pasta-temporária>/node_modules/@electric-sql/pglite
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const [root, pglitePath] = process.argv.slice(2)
const { PGlite } = await import(pathToFileURL(path.join(pglitePath, 'dist/index.js')).href)
const db = new PGlite()
const M = '00000000-0000-4000-8000-000000000001', P = '00000000-0000-4000-8000-000000000002'
const patch = fs.readFileSync(path.join(root, 'supabase/46_beta-5.8-menus-e-musica.sql'), 'utf8')

await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function public.is_mestre() returns boolean language sql stable as $$ select auth.uid() = '${M}' $$;
  create publication supabase_realtime;
  grant usage on schema public, auth to anon, authenticated;
  create table battle_sessions (id uuid primary key default gen_random_uuid(), status text not null default 'active');
  alter table battle_sessions enable row level security;
  create policy ler on battle_sessions for select to authenticated using (true);
  create policy mestre on battle_sessions for all to authenticated using (public.is_mestre()) with check (public.is_mestre());
  grant select, update on battle_sessions to authenticated;
  insert into battle_sessions default values;
`)
await db.exec(patch)
const as = (uid, role = 'authenticated') => db.exec(`reset role; set test.uid = '${uid}'; set role ${role}`)
const ler = async () => Object.fromEntries((await db.query('select chave, visivel from menus_visiveis')).rows.map((r) => [r.chave, r.visivel]))

await as(P)
assert.deepEqual(await ler(), { vtt: true, ficha: true, lores: true, metricas: true, 'mini-jogos': true, natal: true, destinos: false })
await assert.rejects(db.query(`update menus_visiveis set visivel = false where chave = 'lores'`).then((r) => { if (!r.affectedRows) throw new Error('row-level security') }), /row-level security/)
await assert.rejects(db.query(`insert into menus_visiveis values ('x', true)`), /row-level security/)
assert.equal((await db.query(`update battle_sessions set music_started_at = now() returning id`)).rows.length, 0, 'jogador não inicia a música')

await as(M)
await db.query(`insert into menus_visiveis (chave, visivel) values ('destinos', true), ('lores', false) on conflict (chave) do update set visivel = excluded.visivel`)
assert.equal((await db.query(`update battle_sessions set music_started_at = now() returning music_started_at`)).rows.length, 1)

await db.exec('reset role')
await db.exec(patch) // rodar de novo não desfaz a escolha do mestre
await as(P)
const depois = await ler()
assert.equal(depois.destinos, true); assert.equal(depois.lores, false)
assert.notEqual((await db.query('select music_started_at from battle_sessions')).rows[0].music_started_at, null)
assert.equal((await db.query(`select 1 from pg_publication_tables where tablename = 'menus_visiveis'`)).rows.length, 1)
await as('', 'anon')
await assert.rejects(db.query('select * from menus_visiveis'), /permission denied/)
console.log('OK: menus visíveis e música do combate (patch 46), aplicado duas vezes')
