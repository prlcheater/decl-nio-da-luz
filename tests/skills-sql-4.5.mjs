// Teste da Beta 4.5 (perícias com buff) em Postgres local (PGlite, em memória). Não toca no Supabase.
// Uso: node tests/skills-sql-4.5.mjs . <pasta-temporária>/node_modules/@electric-sql/pglite
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const [root, pglitePath] = process.argv.slice(2)
const { PGlite } = await import(pathToFileURL(path.join(pglitePath, 'dist/index.js')).href)
const db = new PGlite()
const sql = (f) => fs.readFileSync(path.join(root, 'supabase', f), 'utf8')
const PATCH = '35_beta-4.5-pericias-com-buff.sql'
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
  create publication supabase_realtime;
`)
for (const f of fs.readdirSync(path.join(root, 'supabase')).filter((f) => /^\d\d_.*\.sql$/.test(f) && f.slice(0, 2) <= '37' && !/storage|musica|^99/.test(f)).sort()) await db.exec(sql(f))
const val = async (q, p) => Object.values((await db.query(q, p)).rows[0] ?? {})[0]
const M = '00000000-0000-4000-8000-000000000001', P = '00000000-0000-4000-8000-000000000002'
await db.exec(`insert into auth.users values ('${M}','m@x'),('${P}','a@x');
  insert into profiles(id, username, role) values ('${M}','Mestre','mestre'),('${P}','Aya','player'); set test.uid = '${M}'`)
const A = await val(`insert into characters(user_id,name,level,hp_current,ep_current,attack,resistance,agility,intellect) values ('${P}','Aya',5,100,100,4,2,3,3) returning id`)
const bonuses = () => val(`select skill_bonuses from characters where id = $1`, [A])
const skill = async (def) => {
  const id = await val(`insert into skills_passive(name, definition) values ('x', $1::jsonb) returning id`, [JSON.stringify(def)])
  await db.query(`insert into character_skills_passive(character_id, skill_id) values ($1,$2)`, [A, id])
  return id
}
await skill({})
assert.deepEqual(await bonuses(), {})
const s1 = await skill({ buffs: { resistance: 2, attack: 1 } })
const s2 = await skill({ buffs: { resistance: 99, intellect: 1, sorte: 3, agility: 'x' } })
assert.deepEqual(await bonuses(), { resistance: 5, attack: 1, intellect: 1 })
await db.query(`update skills_passive set definition = '{"buffs":{"resistance":1,"intellect":1}}' where id = $1`, [s2])
assert.deepEqual(await bonuses(), { resistance: 3, attack: 1, intellect: 1 })
console.log('OK: soma, limite de +3, narrativa e edição')

const S = await val(`insert into battle_sessions(status) values ('active') returning id`)
const pA = await val(`insert into battle_participants(battle_session_id,character_id,name,side,initiative_roll,initiative_bonus,initiative_total) values ($1,$2,'Aya','aliado',0,0,9) returning id`, [S, A])
const base = await val(`select combat_participant_base($1)`, [pA])
assert.equal(base.attack, 5); assert.equal(base.resistance, 5)
assert.equal(base.hp_max, 500 + 5 * 150 + 50); assert.equal(base.ep_max, 300 + 4 * 100 + 40)
await db.query(`select combat_next_turn($1, 0)`, [S])
assert.equal(await val(`select ep_current from characters where id = $1`, [A]), 174)
assert.equal(await val(`select hp_current from characters where id = $1`, [A]), 139)

const heal = { version: 1, effects: [{ kind: 'cura', scaler: 'intellect', element: null, appliesElement: false, target: 'self', attribute: null, amount: null, duration: null, state: null }] }
const H = await val(`select create_structured_ability('character',$1,'Cura','','comum',10,$2::jsonb)`, [A, JSON.stringify(heal)])
await db.query(`update abilities set combat_enabled = true where id = $1`, [H])
await db.query(`update characters set hp_current = 1295, ep_current = 700 where id = $1`, [A])
await db.query(`select combat_use_ability(gen_random_uuid(),$1,$2,$1)`, [pA, H])
assert.equal(await val(`select hp_current from characters where id = $1`, [A]), 1300)
console.log('OK: combate, cura e virada de rodada usam o PV/PE máximo com perícia')

await db.exec(`set test.uid = '${P}'`)
await assert.rejects(db.query(`update characters set skill_bonuses = '{"attack":50}' where id = $1`, [A]), /mestre/)
await db.exec(`set test.uid = '${M}'`)
await db.exec(sql(PATCH)); await db.exec(sql(PATCH))
assert.deepEqual(await bonuses(), { resistance: 3, attack: 1, intellect: 1 })
await db.query(`delete from character_skills_passive where skill_id = $1`, [s1])
await db.query(`delete from skills_passive where id = $1`, [s2])
assert.deepEqual(await bonuses(), {})
await db.query(`delete from battle_sessions where id = $1`, [S])
await skill({ buffs: { attack: 1 } })
await db.query(`delete from characters where id = $1`, [A])
await db.exec(`create schema if not exists storage; create table if not exists storage.buckets (id text, public boolean)`)
const res = await db.exec(sql('99_verificar-instalacao.sql'))
assert.equal(res[0].rows.find((r) => r['#'] === '35').status, 'OK')
console.log('OK: jogador não altera o bônus, patch reaplicável, remoção zera e conferência 99')
process.exit(0)
