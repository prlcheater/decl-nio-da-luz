// Teste da Beta 4.6 (reações extras) em Postgres local (PGlite, em memória). Não toca no Supabase.
// Uso: node tests/reactions-sql-4.6.mjs . <pasta-temporária>/node_modules/@electric-sql/pglite
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const [root, pglitePath] = process.argv.slice(2)
const { PGlite } = await import(pathToFileURL(path.join(pglitePath, 'dist/index.js')).href)
const db = new PGlite()
const sql = (f) => fs.readFileSync(path.join(root, 'supabase', f), 'utf8')
const PATCH = '36_beta-4.6-reacoes-extras.sql'
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
  create publication supabase_realtime;
`)
for (const f of fs.readdirSync(path.join(root, 'supabase')).filter((f) => /^\d\d_.*\.sql$/.test(f) && f.slice(0, 2) <= '36' && !/storage|musica|^99/.test(f)).sort()) await db.exec(sql(f))
const val = async (q, p) => Object.values((await db.query(q, p)).rows[0] ?? {})[0]
const M = '00000000-0000-4000-8000-000000000001', P = '00000000-0000-4000-8000-000000000002'
await db.exec(`insert into auth.users values ('${M}','m@x'),('${P}','a@x');
  insert into profiles(id, username, role) values ('${M}','Mestre','mestre'),('${P}','Aya','player'); set test.uid = '${M}'`)
const A = await val(`insert into characters(user_id,name,level,hp_current,ep_current,attack,resistance,agility,intellect) values ('${P}','Aya',5,100,100,4,2,3,3) returning id`)
const E = await val(`insert into enemies(name,tier,level,attack,resistance,intellect,charisma) values ('Alvo','comum',5,1,1,1,1) returning id`)
const I = await val(`insert into enemy_instances(enemy_id,label,hp_current,ep_current) values ('${E}','Alvo',90000,600) returning id`)
const S = await val(`insert into battle_sessions(status) values ('active') returning id`)
const part = (c, i, name, side, init) => val(`insert into battle_participants(battle_session_id,character_id,enemy_instance_id,name,side,initiative_roll,initiative_bonus,initiative_total) values ($1,$2,$3,$4,$5,0,0,$6) returning id`, [S, c, i, name, side, init])
const pA = await part(A, null, 'Aya', 'aliado', 9), pI = await part(null, I, 'Alvo', 'inimigo', 1)
const eff = (o) => ({ kind: 'dano', scaler: 'attack', element: null, appliesElement: false, target: 'enemy', attribute: null, amount: null, duration: null, state: null, ...o })
const extra = (o) => eff({ kind: 'reacoes', target: 'self', amount: 3, duration: 2, ...o })
const def = (...effects) => JSON.stringify({ version: 1, effects })
const valid = (d) => val(`select valid_ability_definition($1::jsonb)`, [d])
assert.equal(await valid(def(eff(), extra())), true)
for (const bad of [{ amount: 6 }, { amount: null }, { duration: 6 }, { duration: null }, { target: 'ally' }, { element: 'Ignis' }]) assert.equal(await valid(def(extra(bad))), false, JSON.stringify(bad))
assert.equal(await valid(def(eff({ amount: 2 }))), false)
console.log('OK: definição aceita o efeito e recusa valores inválidos')

const ult = await val(`select create_structured_ability('character',$1,'Ult','','suprema',1,$2::jsonb)`, [A, def(eff(), extra())])
await db.query(`update abilities set combat_enabled = true where id = $1`, [ult])
const round = (n) => db.query(`update battle_sessions set round_number = $1 where id = $2`, [n, S])
const react = async (id = pA) => (await db.query(`select combat_react($1) as r`, [id])).rows[0].r
const use = async () => {
  await db.query(`update characters set ep_current = 600, hp_current = 500 where id = $1`, [A])
  return val(`select combat_use_ability(gen_random_uuid(),$1,$2,$3)`, [pA, ult, pI])
}
await db.exec(`set test.uid = '${P}'`)
await round(1)
await react()
await assert.rejects(react(), /já usada/)
const result = JSON.stringify(await use())
assert.match(result, /"kind":\s*"dano"/); assert.match(result, /"kind":\s*"reacoes"/)
for (const n of [2, 3, 4]) assert.deepEqual([(await react()).used, n], [n, n])
await assert.rejects(react(), /Todas as reações/)
await round(2)
await use() // renova até a rodada 3, sem somar
for (let i = 0; i < 4; i++) await react()
await assert.rejects(react(), /Todas as reações/)
await round(4)
await react()
await assert.rejects(react(), /já usada/)
await assert.rejects(react(pI), /não controla/)
console.log('OK: 4 por rodada, renova sem somar e volta a 1 no fim')

await db.exec(`set test.uid = '${M}'`)
await db.exec(sql(PATCH)); await db.exec(sql('35_beta-4.5-pericias-com-buff.sql')); await db.exec(sql(PATCH))
await round(5); await use(); for (let i = 0; i < 4; i++) await react()
await react(pI); await assert.rejects(react(pI), /já usada/)
await db.exec(`create schema if not exists storage; create table if not exists storage.buckets (id text, public boolean)`)
const res = await db.exec(sql('99_verificar-instalacao.sql'))
assert.equal(res[0].rows.find((r) => r['#'] === '36').status, 'OK')
console.log('OK: patch reaplicável e conferência 99')
process.exit(0)
