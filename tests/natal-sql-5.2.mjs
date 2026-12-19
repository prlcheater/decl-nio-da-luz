// Teste da Beta 5.2 (Declínio do Natal) em Postgres local (PGlite, em memória). Não toca no Supabase.
// Uso: npm i --prefix <pasta-temporária> @electric-sql/pglite@0.2.17
//      node tests/natal-sql-5.2.mjs . <pasta-temporária>/node_modules/@electric-sql/pglite
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const [root, pglitePath] = process.argv.slice(2)
const { PGlite } = await import(pathToFileURL(path.join(pglitePath, 'dist/index.js')).href)
const db = new PGlite()
const id = (n) => `00000000-0000-4000-8000-00000000000${n}`
const M = id(1), P = id(2), G = id(3), A = id(4), N = id(5)
const patch = fs.readFileSync(path.join(root, 'supabase/45_beta-5.2-declinio-do-natal.sql'), 'utf8')

await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function public.is_mestre() returns boolean language sql stable as $$ select auth.uid() = '${M}' $$;
  create publication supabase_realtime;
  grant usage on schema public, auth to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  create table characters (id uuid primary key, user_id uuid, name text, portrait_url text);
  alter table characters enable row level security;
  insert into characters values ('${G}', '${M}', 'Veigas', 'foto-g'), ('${A}', '${P}', 'Lira', 'foto-a'), ('${N}', null, 'Robinson', null);
`)
await db.exec(patch)
await db.exec(patch)
const as = (uid, role = 'authenticated') => db.exec(`reset role; set test.uid = '${uid}'; set role ${role}`)
const comecar = (times, min = 10) => db.query('select natal_comecar($1, $2) as id', [JSON.stringify(times), min]).then((r) => r.rows[0].id)
const times = { [G]: 'grinch', [A]: 'ajudante', [N]: 'ajudante' }

await as(P)
await assert.rejects(comecar(times), /Só o mestre/)
await assert.rejects(db.query(`insert into natal_jogos (jogadores, config) values ('[]', '{}')`), /row-level security/)

await as(M)
await assert.rejects(comecar({ [G]: 'grinch' }), /pelo menos um/)
await assert.rejects(comecar({}), /pelo menos um/)
await assert.rejects(comecar({ [N]: 'grinch', [A]: 'ajudante' }), /Só elementalistas/)
await assert.rejects(comecar(times, 0), /Duração/)
const um = await comecar(times)
await db.query(`insert into natal_estados values ($1, '{"agora":1}') on conflict (jogo_id) do update set estado = excluded.estado`, [um])
const dois = await comecar(times, 5)

await as(P)
const jogos = (await db.query(`select * from natal_jogos where status = 'jogando'`)).rows
assert.equal(jogos.length, 1, 'uma partida por vez')
assert.equal(jogos[0].id, dois)
assert.deepEqual(jogos[0].config, { minutos: 5 })
assert.deepEqual(jogos[0].jogadores.map((j) => [j.nome, j.papel, j.controle]), [['Veigas', 'grinch', M], ['Lira', 'ajudante', P], ['Robinson', 'ajudante', null]])
assert.equal((await db.query('select * from natal_estados')).rows.length, 0, 'jogador não lê o estado salvo')
assert.equal((await db.query(`update natal_jogos set status = 'fim' returning id`)).rows.length, 0, 'jogador não encerra')
assert.deepEqual((await db.query('select foto from natal_fotos($1) order by foto', [dois])).rows.map((r) => r.foto), ['foto-a', 'foto-g', null])

await as(M)
assert.equal((await db.query(`update natal_jogos set status = 'fim', vencedor = 'grinch' where id = $1 returning id`, [dois])).rows.length, 1)
await as('', 'anon')
await assert.rejects(db.query('select * from natal_jogos'), /permission denied/)
await assert.rejects(db.query('select * from natal_fotos($1)', [dois]), /permission denied/)
await db.exec('reset role')
await db.exec(patch)
assert.equal((await db.query('select * from natal_jogos')).rows.length, 2, 'rodar de novo não apaga partidas')
console.log('OK: patch 45 aplica três vezes; só o mestre abre e encerra; NPC não é Grinch; jogador vê a partida e as fotos')
