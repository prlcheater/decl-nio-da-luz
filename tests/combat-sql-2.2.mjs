// Teste das Betas 2.2 e 2.4 em Postgres local (PGlite, em memória). Não toca no Supabase.
// Aplica a cadeia inteira de patches (01 → 18, menos o 10, que é Storage) e
// confere o ataque básico e as partículas/estouro.
// Uso: npm i --prefix <pasta-temporária> @electric-sql/pglite@0.2.17
//      node tests/combat-sql-2.2.mjs . <pasta-temporária>/node_modules/@electric-sql/pglite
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
  '16_beta-1.9-tick-vtt.sql', '17_beta-2.1-particulas.sql', '18_beta-2.2-correcoes-combate.sql']
for (const f of PATCHES) {
  try { await db.exec(sql(f)) } catch (e) { console.error('FALHOU em', f, e.message); process.exit(1) }
}
await db.exec(sql('18_beta-2.2-correcoes-combate.sql'))
console.log('OK: cadeia 01 → 18 aplicada; 18 roda duas vezes')

const M = '00000000-0000-4000-8000-000000000001', P1 = '00000000-0000-4000-8000-000000000002'
const as = (uid) => db.exec(`set test.uid = '${uid}'`)
const val = async (q, p) => Object.values((await db.query(q, p)).rows[0] ?? {})[0]
const rpc = async (q, p) => (await db.query(q, p)).rows[0].r
async function fails(q, p, re) {
  try { await db.query(q, p) } catch (e) { assert.match(e.message, re); return }
  assert.fail('esperava erro ' + re + ' em ' + q)
}
const uuid = () => crypto.randomUUID()

await db.exec(`
  insert into auth.users values ('${M}','m@x'),('${P1}','a@x');
  insert into profiles(id, username, role) values ('${M}','Mestre','mestre'),('${P1}','Aya','player');
`)
await as(M)
const A = await val(`insert into characters(user_id,name,level,hp_current,ep_current,attack,resistance,agility,intellect) values ('${P1}','Aya',10,2000,1000,4,2,3,3) returning id`)
const E = await val(`insert into enemies(name,tier,level,attack,resistance,intellect,charisma) values ('Sentinela','comum',10,3,1,2,4) returning id`)
const I1 = await val(`insert into enemy_instances(enemy_id,label,hp_current,ep_current) values ('${E}','Sentinela',5000,600) returning id`)

const def = JSON.stringify({ version: 1, particulas: true, effects: [{ kind: 'dano', scaler: 'attack', element: 'Ignis', appliesElement: false, target: 'enemy', attribute: null, amount: null, duration: null, state: null }] })
const fire = await val(`select create_structured_ability('character',$1,'Chama','',$2,1,$3::jsonb)`, [A, 'comum', def])
await db.query(`update abilities set combat_enabled = true where id = $1`, [fire])

const S = await val(`insert into battle_sessions(status) values ('active') returning id`)
const part = (c, i, name, side, init) => val(`insert into battle_participants(battle_session_id,character_id,enemy_instance_id,name,side,initiative_roll,initiative_bonus,initiative_total) values ($1,$2,$3,$4,$5,0,0,$6) returning id`, [S, c, i, name, side, init])
const pA = await part(A, null, 'Aya', 'aliado', 30)
const pI = await part(null, I1, 'Sentinela', 'inimigo', 20)
const S2 = await val(`insert into battle_sessions(status) values ('active') returning id`)
const pOutro = await val(`insert into battle_participants(battle_session_id,character_id,enemy_instance_id,name,side,initiative_roll,initiative_bonus,initiative_total) values ($1,null,$2,'Fora','inimigo',0,0,1) returning id`, [S2, I1])

await as(P1)
const hp = () => val(`select hp_current from enemy_instances where id = $1`, [I1])

// Habilidade nula em combat_use_ability: erro claro (antes era "não pertence").
await fails(`select combat_use_ability($1,$2,null,$3,null,false,null)`, [uuid(), pA, pI], /ataque básico usa combat_basic_attack/)

// Ataque básico: funciona, é idempotente e vale 1x por turno.
const before = await hp()
const id1 = uuid()
const r1 = await rpc(`select combat_basic_attack($1,$2,$3,null) as r`, [id1, pA, pI])
assert.equal(r1.basico, true)
assert.equal(r1.effects[0].kind, 'dano')
assert.equal(await hp(), before - r1.effects[0].hp_loss)
const again = await rpc(`select combat_basic_attack($1,$2,$3,null) as r`, [id1, pA, pI])
assert.deepEqual(again, r1, 'mesmo id devolve o mesmo resultado')
assert.equal(await hp(), before - r1.effects[0].hp_loss, 'clique duplo não ataca de novo')
await fails(`select combat_basic_attack($1,$2,$3,null)`, [uuid(), pA, pI], /já usado neste turno/)
console.log('OK: ataque básico funciona, é idempotente e vale 1x por turno')

// Alvo de outro combate e fogo amigo são recusados (testado no turno seguinte).
await as(M)
await db.query(`select combat_next_turn($1,0)`, [S])
await db.query(`select combat_next_turn($1,1)`, [S])
await as(P1)
await fails(`select combat_basic_attack($1,$2,$3,null)`, [uuid(), pA, pOutro], /não está neste combate/)
await fails(`select combat_basic_attack($1,$2,$3,null)`, [uuid(), pA, pA], /Sem fogo amigo/)
await db.query(`select combat_basic_attack($1,$2,$3,null)`, [uuid(), pA, pI])
console.log('OK: nova rodada libera o básico; alvo de fora e fogo amigo recusados')

// Partículas entram no resultado; o estouro aparece no resultado e no log.
await as(M)
await db.query(`select combat_next_turn($1,0)`, [S])
await db.query(`select combat_next_turn($1,1)`, [S])
await as(P1)
const r2 = await rpc(`select combat_use_ability($1,$2,$3,$4,null,false,null) as r`, [uuid(), pA, fire, pI])
assert.ok(r2.effects.some((e) => e.kind === 'particula' && e.step === 1), 'partícula aparece no resultado')
assert.equal(await val(`select stacks from battle_effects where condition_id = 'particula_Ignis' or condition_id = 'particula_ignis'`), 1)
await as(M)
await db.query(`select combat_next_turn($1,0)`, [S])
await db.query(`select combat_next_turn($1,1)`, [S])
await as(P1)
const burstId = uuid()
const r3 = await rpc(`select combat_basic_attack($1,$2,$3,'Ignis') as r`, [burstId, pA, pI])
const estouro = r3.effects.find((e) => e.extra !== undefined)
assert.ok(estouro, 'estouro aparece no resultado')
assert.equal(estouro.particles, 1)
const logged = await val(`select result from battle_actions where id = $1`, [burstId])
assert.equal(logged.effects.length, r3.effects.length, 'log igual ao resultado')
assert.equal(await val(`select count(*)::int from battle_effects where condition_id like 'particula_%'`), 0, 'pilha consumida')
console.log('OK: partículas e estouro entram no resultado e no log')

// Dano contínuo (1.9): a habilidade aplica a condição e o turno paga o tick.
await as(M)
const burnDef = JSON.stringify({ version: 1, condicoes: ['queimadura'], effects: [{ kind: 'dano', scaler: 'attack', element: null, appliesElement: false, target: 'enemy', attribute: null, amount: null, duration: null, state: null }] })
const burn = await val(`select create_structured_ability('character',$1,'Brasa','',$2,1,$3::jsonb)`, [A, 'comum', burnDef])
await db.query(`update abilities set combat_enabled = true where id = $1`, [burn])
await db.query(`select combat_next_turn($1,0)`, [S])
await db.query(`select combat_next_turn($1,1)`, [S])
await as(P1)
const r4 = await rpc(`select combat_use_ability($1,$2,$3,$4,null,false,null) as r`, [uuid(), pA, burn, pI])
assert.ok(r4.effects.some((e) => e.kind === 'condicao' && e.condition === 'queimadura'))
const hpBeforeTick = await hp()
await as(M)
const turn = await rpc(`select combat_next_turn($1,0) as r`, [S])
const tick = turn.ticks.find((t) => t.target === pI)
assert.ok(tick && tick.hp_loss >= 0, 'tick no início do turno do alvo')
assert.equal(await hp(), hpBeforeTick - tick.hp_loss)
console.log('OK: dano contínuo aplica e paga o tick no turno do alvo')

// Beta 2.4 (patch 19): jogador só move o próprio token, e só na própria vez.
await db.exec(sql('19_beta-2.4-mover-na-vez.sql'))
await db.exec(sql('19_beta-2.4-mover-na-vez.sql'))
await as(M)
const mapId = await val(`insert into battle_maps(battle_session_id) values ($1) returning id`, [S])
const tA = await val(`insert into battle_tokens(battle_session_id,map_id,participant_id,label) values ($1,$2,$3,'Aya') returning id`, [S, mapId, pA])
const tI = await val(`insert into battle_tokens(battle_session_id,map_id,participant_id,label) values ($1,$2,$3,'Sentinela') returning id`, [S, mapId, pI])
assert.equal(await val(`select combat_current_participant($1)`, [S]), pI, 'agora é a vez da Sentinela')
await as(P1)
await fails(`select vtt_move_token($1,0.2,0.2)`, [tA], /na sua vez/)
await fails(`select vtt_move_token($1,0.2,0.2)`, [tI], /Sem permissão/)
await as(M)
await db.query(`select vtt_move_token($1,0.9,0.9)`, [tI])
await db.query(`select combat_next_turn($1,1)`, [S])
await as(P1)
await db.query(`select vtt_move_token($1,0.25,0.75)`, [tA])
assert.equal(await val(`select x from battle_tokens where id = $1`, [tA]), 0.25)
await as(M)
await db.query(`update battle_sessions set status = 'ended' where id = $1`, [S])
await as(P1)
await fails(`select vtt_move_token($1,0.5,0.5)`, [tA], /não está ativo/)
console.log('OK: patch 19 — jogador move só o próprio token na própria vez; mestre move sempre')

// Beta 2.5 (patch 20): aplica sobre a cadeia (duas vezes) e o básico continua funcionando.
await db.exec(sql('20_beta-2.5-dano-e-icones.sql'))
await db.exec(sql('20_beta-2.5-dano-e-icones.sql'))
await as(M)
await db.query(`update battle_sessions set status = 'active' where id = $1`, [S])
await as(P1)
const hp25 = await hp()
const r25 = await rpc(`select combat_basic_attack($1,$2,$3,null) as r`, [uuid(), pA, pI])
assert.equal(await hp(), hp25 - r25.effects[0].hp_loss)
assert.ok(r25.effects[0].raw >= Math.round((3 + 40) * 1.8) && r25.effects[0].raw <= Math.round((3 + 80) * 1.8), 'básico = 60% da comum x3 (Ataque 4)')
console.log('OK: patch 20 aplica; básico com a nova conta')

// Beta 2.6 (patch 21): até 2 ações por turno e só o mestre passa o turno.
await db.exec(sql('21_beta-2.6-turno-do-mestre.sql'))
await db.exec(sql('21_beta-2.6-turno-do-mestre.sql'))
const cur = () => val(`select current_turn_index from battle_sessions where id = $1`, [S])
await as(P1)
await fails(`select combat_next_turn($1,$2)`, [S, await cur()], /Só o mestre passa o turno/)
const rn = await val(`select round_number from battle_sessions where id = $1`, [S])
const insAct = `insert into battle_actions(id, battle_session_id, actor_participant_id, kind, round_number, result) values ($1,$2,$3,'ability',$4,'{}')`
const used = Number(await val(`select count(*) from battle_actions where battle_session_id = $1 and actor_participant_id = $2 and round_number = $3 and kind = 'ability'`, [S, pA, rn]))
for (let i = used; i < 2; i++) await db.query(insAct, [uuid(), S, pA, rn])
await fails(insAct, [uuid(), S, pA, rn], /Limite de 2 ações por turno/)
await as(M)
await db.query(`select combat_next_turn($1,$2)`, [S, await cur()])
console.log('OK: patch 21 aplica; 3ª ação barrada; só o mestre passa o turno')

// Beta 2.7 (patch 22): habilidade em área atinge o principal e os extras do mesmo lado.
await db.exec(sql('22_beta-2.7-area.sql'))
await db.exec(sql('22_beta-2.7-area.sql'))
const defArea = JSON.stringify({ version: 1, area: 'media', effects: [{ kind: 'dano', scaler: 'attack', element: null, appliesElement: false, target: 'enemy', attribute: null, amount: null, duration: null, state: null }] })
const onda = await val(`select create_structured_ability('character',$1,'Onda','',$2,1,$3::jsonb)`, [A, 'comum', defArea])
await db.query(`update abilities set combat_enabled = true where id = $1`, [onda])
const I2 = await val(`insert into enemy_instances(enemy_id,label,hp_current,ep_current) values ('${E}','Sentinela 2',5000,600) returning id`)
const pI2 = await part(null, I2, 'Sentinela 2', 'inimigo', 10)
for (let i = 0; i < 4 && (await val(`select combat_current_participant($1)`, [S])) !== pA; i++) await db.query(`select combat_next_turn($1,$2)`, [S, await cur()])
await as(P1)
const hpI2 = () => val(`select hp_current from enemy_instances where id = $1`, [I2])
const [h1, h2] = [await hp(), await hpI2()]
const ra = await rpc(`select combat_use_ability($1,$2,$3,$4,null,false,null,$5::uuid[]) as r`, [uuid(), pA, onda, pI, [pI2]])
assert.deepEqual(ra.targets, [pI, pI2])
assert.ok(await hp() < h1 && await hpI2() < h2, 'área tira vida dos dois')
await fails(`select combat_use_ability($1,$2,$3,$4,null,false,null,$5::uuid[])`, [uuid(), pA, fire, pI, [pI2]], /não é em área/)
await fails(`select combat_use_ability($1,$2,$3,$4,null,false,null,$5::uuid[])`, [uuid(), pA, onda, pI, [pA]], /mesmo lado/)
console.log('OK: patch 22 aplica; área acerta os dois e recusa alvo de outro lado')

console.log('\nTodos os testes da 2.2 e 2.4 passaram.')
