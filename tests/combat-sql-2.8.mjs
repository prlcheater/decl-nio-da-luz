// Teste da Beta 2.8 (invocações) em Postgres local (PGlite, em memória). Não toca no Supabase.
// Uso: npm i --prefix <pasta-temporária> @electric-sql/pglite@0.2.17
//      node tests/combat-sql-2.8.mjs . <pasta-temporária>/node_modules/@electric-sql/pglite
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
const PATCHES = ['01_schema.sql', '02_seguranca-e-combate.sql', '03_fichas-mestre-npcs.sql', '04_habilidades-estruturadas.sql',
  '05_combate-servidor.sql', '06_elementos-e-reacoes.sql', '07_seed.sql', '09_beta-1.4-vtt.sql', '11_beta-1.5-central-de-dados.sql',
  '12_beta-1.6-dados-origem.sql', '13_beta-1.7-lore.sql', '14_beta-1.7-itens.sql', '15_beta-1.9-condicoes.sql',
  '16_beta-1.9-tick-vtt.sql', '17_beta-2.1-particulas.sql', '18_beta-2.2-correcoes-combate.sql', '19_beta-2.4-mover-na-vez.sql',
  '20_beta-2.5-dano-e-icones.sql', '21_beta-2.6-turno-do-mestre.sql', '22_beta-2.7-area.sql',
  '23_beta-2.8-invocacoes.sql', '23_beta-2.8-invocacoes.sql']
for (const f of PATCHES) {
  try { await db.exec(sql(f)) } catch (e) { console.error('FALHOU em', f, e.message); process.exit(1) }
}
console.log('OK: cadeia 01 → 23 aplicada; 23 roda duas vezes')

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
// Validação: sem quantidade manual, alvo self, duração obrigatória.
assert.equal(await val(`select valid_ability_definition($1::jsonb)`, [summonDef(3, 'Drone')]), true)
assert.equal(await val(`select valid_ability_definition($1::jsonb)`, [summonDef(3, 'Drone', 2)]), false)
assert.equal(await val(`select valid_ability_definition($1::jsonb)`, [summonDef(null, 'Drone')]), false)
assert.equal(await val(`select valid_ability_definition($1::jsonb)`, [summonDef(2, 'x'.repeat(41))]), false)
assert.equal(await val(`select combat_ability_supported($1::jsonb)`, [summonDef(2, 'Drone')]), true)
// Quantidade = qualidade + nível.
const counts = (await db.query(`select combat_summon_count(t, l) as n from (values ('comum',1),('comum',6),('comum',10),('especial',1),('especial',5),('especial',10),('suprema',1),('suprema',4),('suprema',10)) v(t,l)`)).rows.map((r) => r.n)
assert.deepEqual(counts, [1, 2, 2, 2, 3, 4, 3, 4, 6])
console.log('OK: validação do efeito invocacao e quantidade por qualidade + nível')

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
const r1 = await use(pA, pA)
const item = r1.effects[0]
assert.equal(item.kind, 'invocacao')
assert.equal(item.quantity, 2, 'Especial nível 1 = 2')
assert.equal(item.hp_max, Math.round((500 + 2 * 150 + 100) * 0.35))
const summons = (await db.query(`select * from battle_participants where summoner_participant_id = $1 order by name`, [pA])).rows
assert.equal(summons.length, 2)
assert.deepEqual(summons.map((s) => s.name), ['Drone 1', 'Drone 2'])
assert.equal(await val(`select count(*)::int from battle_tokens where participant_id = any($1)`, [summons.map((s) => s.id)]), 2)
console.log('OK: invoca 2 drones (limite Especial) com PV de 35% e tokens ao lado')

// Fora da fila: o turno atual continua sendo Aya e a contagem ignora as invocações.
assert.equal(await val(`select combat_current_participant($1)`, [S]), pA)
const base = await val(`select combat_participant_base($1)`, [summons[0].id])
assert.equal(base.kind, 'summon')
assert.equal(base.user_id, P1)
assert.equal(base.attack, Math.round(4 * 0.35))

// Ataque padrão: uma vez por turno, só no turno do invocador, sem fogo amigo.
const atk = (s, t, id = uuid()) => rpc(`select combat_summon_attack($1,$2,$3) as r`, [id, s, t])
await fails(`select combat_summon_attack($1,$2,$3)`, [uuid(), summons[0].id, pA], /fogo amigo/)
const a1 = await atk(summons[0].id, pI)
assert.equal(a1.invocacao, true)
assert.ok(a1.effects[0].raw > 0)
await fails(`select combat_summon_attack($1,$2,$3)`, [uuid(), summons[0].id, pI], /já atacou/)
await atk(summons[1].id, pI)
console.log('OK: cada invocação ataca uma vez por turno')

// Outro jogador não controla; o dono move o token no próprio turno.
await as(P2)
await fails(`select combat_summon_attack($1,$2,$3)`, [uuid(), summons[0].id, pI], /não controla/)
await as(P1)
const tok = await val(`select id from battle_tokens where participant_id = $1`, [summons[0].id])
await db.query(`select vtt_move_token($1, 0.2, 0.2)`, [tok])

// Nível 5: Especial passa a 3 unidades.
await as(M)
await db.query(`update character_abilities set level = 5 where ability_id = $1`, [esp])
// Reusar substitui (zera a recarga para testar na mesma rodada).
await as(M)
await db.query(`delete from battle_ability_cooldowns`)
await as(P1)
await use(pA, pA)
assert.equal(await val(`select count(*)::int from battle_participants where summoner_participant_id = $1`, [pA]), 3)
assert.equal(await val(`select count(*)::int from battle_participants where id = $1`, [summons[0].id]), 0)
console.log('OK: usar de novo substitui as invocações anteriores')

// Dano numa invocação e limpeza a 0 PV.
const cur = (await db.query(`select id from battle_participants where summoner_participant_id = $1 order by name`, [pA])).rows
await as(M)
await db.query(`update battle_participants set summon_hp = 1 where id = $1`, [cur[0].id])
await db.query(`select combat_apply_damage($1, 5000)`, [cur[0].id])
assert.equal(await val(`select summon_hp from battle_participants where id = $1`, [cur[0].id]), 0)
await db.query(`select combat_cleanup_summons($1)`, [S])
assert.equal(await val(`select count(*)::int from battle_participants where id = $1`, [cur[0].id]), 0)
console.log('OK: invocação a 0 PV some')

// Duração: 2 turnos de Aya. O turno passa (Aya → Sentinela → Aya → Sentinela).
const idx = () => val(`select current_turn_index from battle_sessions where id = $1`, [S])
await rpc(`select combat_next_turn($1,$2) as r`, [S, await idx()])
assert.equal(await val(`select current_turn_index from battle_sessions where id = $1`, [S]), 1, 'só 2 na fila')
assert.equal(await val(`select summon_turns from battle_participants where id = $1`, [cur[1].id]), 1)
await rpc(`select combat_next_turn($1,$2) as r`, [S, await idx()])
assert.equal(await val(`select combat_current_participant($1)`, [S]), pA)
const end = await rpc(`select combat_next_turn($1,$2) as r`, [S, await idx()])
assert.deepEqual(end.summons_gone, ['Drone 2', 'Drone 3'])
assert.equal(await val(`select count(*)::int from battle_participants where summoner_participant_id = $1`, [pA]), 0)
console.log('OK: a invocação some ao fim da duração (turnos do invocador)')

// Invocador cai → invocações somem.
await rpc(`select combat_next_turn($1,$2) as r`, [S, await idx()])
await db.query(`delete from battle_ability_cooldowns`)
await as(P1)
await use(pA, pA)
await as(M)
await db.query(`update characters set hp_current = 0 where id = $1`, [A])
await db.query(`select combat_cleanup_summons($1)`, [S])
assert.equal(await val(`select count(*)::int from battle_participants where summoner_participant_id = $1`, [pA]), 0)
console.log('OK: invocador caído leva as invocações')
console.log('TUDO OK')
