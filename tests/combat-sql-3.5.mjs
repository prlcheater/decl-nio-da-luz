// Teste da Beta 3.5 (reação, turno das invocações, desenhos) em Postgres local (PGlite, em memória). Não toca no Supabase.
// Uso: npm i --prefix <pasta-temporária> @electric-sql/pglite@0.2.17
//      node tests/combat-sql-3.5.mjs . <pasta-temporária>/node_modules/@electric-sql/pglite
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
const PATCHES = fs.readdirSync(path.join(root, 'supabase')).filter((f) => /^\d\d_.*\.sql$/.test(f) && f.slice(0, 2) <= '38' && !/storage|musica|^99/.test(f)).sort()
PATCHES.push('30_beta-3.5-vtt-reacao-invocacoes-desenho.sql')
for (const f of PATCHES) {
  try { await db.exec(sql(f)) } catch (e) { console.error('FALHOU em', f, e.message); process.exit(1) }
}
console.log('OK: cadeia 01 → 30 aplicada; 30 roda duas vezes')

const M = '00000000-0000-4000-8000-000000000001', P1 = '00000000-0000-4000-8000-000000000002', P2 = '00000000-0000-4000-8000-000000000003'
const as = (uid) => db.exec(`set test.uid = '${uid}'`)
const val = async (q, p) => Object.values((await db.query(q, p)).rows[0] ?? {})[0]
const rpc = async (q, p) => (await db.query(q, p)).rows[0].r
async function fails(q, p, re) {
  try { await db.query(q, p) } catch (e) { assert.match(e.message, re); return }
  assert.fail('esperava erro ' + re + ' em ' + q)
}
const uuid = () => crypto.randomUUID()

await db.exec(`
  insert into auth.users values ('${M}','m@x'),('${P1}','a@x'),('${P2}','b@x');
  insert into profiles(id, username, role) values ('${M}','Mestre','mestre'),('${P1}','Aya','player'),('${P2}','Bo','player');
`)
await as(M)
const A = await val(`insert into characters(user_id,name,level,hp_current,ep_current,attack,resistance,agility,intellect) values ('${P1}','Aya',10,2000,1000,4,2,3,3) returning id`)
const E = await val(`insert into enemies(name,tier,level,attack,resistance,intellect,charisma) values ('Sentinela','comum',10,3,1,2,4) returning id`)
const I1 = await val(`insert into enemy_instances(enemy_id,label,hp_current,ep_current) values ('${E}','Sentinela',50000,600) returning id`)

const summonDef = (turns, name, amount = null) => JSON.stringify({ version: 1, summonName: name, effects: [{ kind: 'invocacao', scaler: 'intellect', element: null, appliesElement: false, target: 'self', attribute: null, amount, duration: turns, state: null }] })

const esp = await val(`select create_structured_ability('character',$1,'Enxame','','especial',1,$2::jsonb)`, [A, summonDef(2, 'Drone')])
await db.query(`update abilities set combat_enabled = true where id = $1`, [esp])

const S = await val(`insert into battle_sessions(status) values ('active') returning id`)
const part = (c, i, name, side, init) => val(`insert into battle_participants(battle_session_id,character_id,enemy_instance_id,name,side,initiative_roll,initiative_bonus,initiative_total) values ($1,$2,$3,$4,$5,0,0,$6) returning id`, [S, c, i, name, side, init])
const pA = await part(A, null, 'Aya', 'aliado', 30)
const pI = await part(null, I1, 'Sentinela', 'inimigo', 20)
const MAP = await val(`insert into battle_maps(battle_session_id) values ($1) returning id`, [S])
await db.query(`insert into battle_tokens(battle_session_id,map_id,participant_id,label,x,y,size) values ($1,$2,$3,'Aya',0.5,0.5,0.06)`, [S, MAP, pA])

await as(P1)
const use = (actor, target) => rpc(`select combat_use_ability($1,$2,$3,$4) as r`, [uuid(), actor, esp, target])
await use(pA, pA)
const summons = (await db.query(`select id from battle_participants where summoner_participant_id = $1 order by name`, [pA])).rows
assert.equal(summons.length, 2)
const atk = (s, t) => rpc(`select combat_summon_attack($1,$2,$3) as r`, [uuid(), s, t])
await fails(`select combat_summon_attack($1,$2,$3)`, [uuid(), summons[0].id, pI], /na vez dela/)
console.log('OK: invocação não ataca no turno normal do dono')
// Combate em andamento: reaplicar o 30 no meio não desfaz nada.
await db.exec(`reset test.uid`)
await db.exec(sql('30_beta-3.5-vtt-reacao-invocacoes-desenho.sql'))
await as(P1)
assert.equal((await db.query(`select id from battle_participants where summoner_participant_id = $1`, [pA])).rows.length, 2)
console.log('OK: patch reaplicado com combate ativo mantém tudo')

// Reação: uma por rodada, só de quem controla.
const r = await rpc(`select combat_react($1) as r`, [pA])
assert.equal(r.name, 'Aya')
await fails(`select combat_react($1)`, [pA], /já usada/)
await fails(`select combat_react($1)`, [pI], /.+/)
await as(P2)
await fails(`select combat_react($1)`, [pA], /.+/)
await as(M)
await rpc(`select combat_react($1) as r`, [pI])
console.log('OK: reação uma vez por rodada, só de quem controla')

// Passar o turno abre a fase das invocações sem mexer no índice.
const idx = () => val(`select current_turn_index from battle_sessions where id = $1`, [S])
const ph = () => val(`select summon_phase from battle_sessions where id = $1`, [S])
const n1 = await rpc(`select combat_next_turn($1,$2) as r`, [S, await idx()])
assert.equal(n1.summon_phase, pA)
assert.equal(await idx(), 0)
assert.equal(await ph(), pA)
await as(P1)
await db.query(`delete from battle_ability_cooldowns`)
await fails(`select combat_use_ability($1,$2,$3,$4)`, [uuid(), pA, esp, pA], /Vez das invocações/)
const a = await atk(summons[0].id, pI)
assert.equal(a.invocacao, true)
await atk(summons[1].id, pI)
console.log('OK: na fase, só as invocações agem')

await as(M)
const n2 = await rpc(`select combat_next_turn($1,$2) as r`, [S, await idx()])
assert.equal(await idx(), 1)
assert.equal(await ph(), null)
await as(P1)
await fails(`select combat_summon_attack($1,$2,$3)`, [uuid(), summons[0].id, pI], /na vez dela/)
console.log('OK: segundo passe avança a fila e fecha a fase')

// Sentinela sem invocações: passa direto.
await as(M)
await rpc(`select combat_next_turn($1,$2) as r`, [S, await idx()])
assert.equal(await ph(), null)
// Nova rodada: Aya pode reagir de novo.
await as(P1)
await rpc(`select combat_react($1) as r`, [pA])
console.log('OK: nova rodada libera a reação')

// 3.5: repetir a mesma habilidade e o básico, até 5 ações por turno (vez de Aya de novo).
await as(M)
assert.equal(await val(`select combat_current_participant($1)`, [S]), pA)
await db.query(`update battle_sessions set summon_phase = null where id = $1`, [S])
await db.query(`delete from battle_participants where summoner_participant_id = $1`, [pA])
await db.query(`update characters set ep_current = 100000 where id = $1`, [A])
await as(P1)
const basic = () => rpc(`select combat_basic_attack($1,$2,$3) as r`, [uuid(), pA, pI])
await basic(); await basic()
await use(pA, pA); await use(pA, pA)
await basic()
await fails(`select combat_basic_attack($1,$2,$3)`, [uuid(), pA, pI], /Limite de 5/)
console.log('OK: repete habilidade e básico, limite de 5 ações')

await as(M)
// 3.5: reações novas. Marca de Ignis no inimigo + golpe de Lexus = buff em toda a equipe.
await as(M)
await db.query(`delete from battle_actions where battle_session_id = $1`, [S])
const dmgDef = (el) => JSON.stringify({ version: 1, effects: [{ kind: 'dano', scaler: 'attack', element: el, appliesElement: true, target: 'enemy', attribute: null, amount: null, duration: 2, state: null }] })
const mk = async (name, el) => {
  const id = await val(`select create_structured_ability('character',$1,$2,'','comum',1,$3::jsonb)`, [A, name, dmgDef(el)])
  await db.query(`update abilities set combat_enabled = true where id = $1`, [id])
  return id
}
const lux = await mk('Raio de Luz', 'Lexus'), ele = await mk('Faísca', 'Élix')
const mark = (el) => db.query(`insert into battle_effects(battle_session_id,target_participant_id,source_participant_id,kind,attribute,amount,remaining_turns,element) values ($1,$2,$3,'marca','',1,2,$4)`, [S, pI, pA, el])
assert.equal(await val(`select combat_reaction('Glácis','Lexus')`), 'luz_glacis')
assert.equal(await val(`select combat_reaction('Umbra','Gaia')`), null)
await mark('Ignis')
await as(P1)
const rl = await rpc(`select combat_use_ability($1,$2,$3,$4) as r`, [uuid(), pA, lux, pI])
assert.equal(rl.effects[0].reaction.name, 'luz_ignis')
assert.equal(await val(`select amount from battle_effects where target_participant_id = $1 and kind = 'buff' and attribute = 'attack'`, [pA]), 3)
await as(M)
await db.query(`delete from battle_effects where target_participant_id = $1 and kind = 'marca'`, [pI])
await mark('Ignis')
await as(P1)
const rs = await rpc(`select combat_use_ability($1,$2,$3,$4) as r`, [uuid(), pA, ele, pI])
assert.equal(rs.effects[0].reaction.name, 'sobrecarga')
console.log('OK: Lexus fortalece a equipe; Élix + Ignis = Sobrecarga')
// 3.5: imobilizado perde a reação.
await as(M)
await db.query(`insert into battle_effects(battle_session_id,target_participant_id,kind,attribute,amount,remaining_turns,condition_id,stacks) values ($1,$2,'condicao','',0,1,'imobilizacao',1)`, [S, pI])
await fails(`select combat_react($1)`, [pI], /Incapacitado/)
console.log('OK: imobilizado não reage')
console.log('TUDO OK')
