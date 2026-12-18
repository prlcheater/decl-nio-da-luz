// Teste da Beta 4.8 (fila de reações, PV/PE travados, energia por rodada, Métricas) em Postgres local (PGlite, em memória). Não toca no Supabase.
// Uso: node tests/combat-sql-4.8.mjs . <pasta-temporária>/node_modules/@electric-sql/pglite
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const [root, pglitePath] = process.argv.slice(2)
const { PGlite } = await import(pathToFileURL(path.join(pglitePath, 'dist/index.js')).href)
const db = new PGlite()
const sql = (f) => fs.readFileSync(path.join(root, 'supabase', f), 'utf8')
const PATCH = '38_beta-4.8-fila-metricas-energia.sql'
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
  create publication supabase_realtime;
`)
for (const f of fs.readdirSync(path.join(root, 'supabase')).filter((f) => /^\d\d_.*\.sql$/.test(f) && f.slice(0, 2) <= '38' && !/storage|musica|^99/.test(f)).sort()) await db.exec(sql(f))
const val = async (q, p) => Object.values((await db.query(q, p)).rows[0] ?? {})[0]
const M = '00000000-0000-4000-8000-000000000001', P = '00000000-0000-4000-8000-000000000002'
await db.exec(`insert into auth.users values ('${M}','m@x'),('${P}','a@x');
  insert into profiles(id, username, role) values ('${M}','Mestre','mestre'),('${P}','Aya','player'); set test.uid = '${M}'`)
const A = await val(`insert into characters(user_id,name,level,hp_current,ep_current,attack,resistance,agility,intellect) values ('${P}','Aya',5,100,100,4,2,3,3) returning id`)
const P2 = '00000000-0000-4000-8000-000000000003'
await db.exec(`insert into auth.users values ('${P2}','b@x'); insert into profiles(id, username, role) values ('${P2}','Bo','player')`)
const B = await val(`insert into characters(user_id,name,level,hp_current,ep_current,attack,resistance,agility,intellect) values ('${P2}','Bo',5,900,600,2,2,2,2) returning id`)
const E = await val(`insert into enemies(name,tier,level,attack,resistance,intellect,charisma) values ('Alvo','comum',5,1,1,1,1) returning id`)
const I = await val(`insert into enemy_instances(enemy_id,label,hp_current,ep_current) values ('${E}','Alvo',900000,600) returning id`)
const S = await val(`insert into battle_sessions(status) values ('active') returning id`)
const part = (c, i, name, side, init) => val(`insert into battle_participants(battle_session_id,character_id,enemy_instance_id,name,side,initiative_roll,initiative_bonus,initiative_total) values ($1,$2,$3,$4,$5,0,0,$6) returning id`, [S, c, i, name, side, init])
// Empate proposital: Alvo e Bo com 9.
const pA = await part(A, null, 'Aya', 'aliado', 12), pI = await part(null, I, 'Alvo', 'inimigo', 9), pB = await part(B, null, 'Bo', 'aliado', 9)
const eff = (o) => ({ kind: 'dano', scaler: 'attack', element: null, appliesElement: false, target: 'enemy', attribute: null, amount: null, duration: null, state: null, ...o })
const ability = async (owner, tier, level, definition) => {
  const id = await val(`select create_structured_ability('character',$1,'H','',$2,$3,$4::jsonb)`, [owner, tier, level, JSON.stringify({ version: 1, ...definition })])
  await db.query(`update abilities set combat_enabled = true where id = $1`, [id])
  return id
}
const as = (u) => db.exec(`set test.uid = '${u}'`)
const q1 = (q, p) => db.query(q, p)
const use = async (actor, ab, target) => {
  await db.exec(`update characters set ep_current = 600, hp_current = greatest(hp_current, 500)`)
  return val(`select combat_use_ability(gen_random_uuid(),$1,$2,$3)`, [actor, ab, target])
}
const basic = (actor, target) => q1(`select combat_basic_attack(gen_random_uuid(),$1,$2)`, [actor, target])
const react = (id) => q1(`select combat_react($1)`, [id])
const turn = (i, r) => q1(`update battle_sessions set current_turn_index = $1, round_number = $2, summon_phase = null where id = $3`, [i, r, S])
const order = async () => (await q1(`select name from battle_participants where battle_session_id = $1 and summoner_participant_id is null order by initiative_total desc, name collate "C", id`, [S])).rows.map((r) => r.name).join()

await db.exec(sql(PATCH)) // reaplicável
const web = async (uid, q, p) => { await as(uid); await db.exec('set role authenticated'); try { return await q1(q, p) } finally { await db.exec('reset role') } }
const end = (id) => q1('select combat_reaction_end($1)', [id])
const hB = await ability(B, 'comum', 1, { effects: [eff()] })

// 1. Fila: Bo clicou primeiro, o inimigo espera.
await as(P); await assert.rejects(react(pA), /Já é a vez/)
await as(P2); await react(pB); await assert.rejects(react(pB), /Já está na fila/)
await as(M); await react(pI)
await assert.rejects(basic(pI, pA), /Aguarde: Bo/)
await as(P2); await use(pB, hB, pI); await basic(pB, pI)
await as(M); await basic(pI, pA)
// Concluir no meio libera o próximo; quem cai não segura a fila.
await turn(0, 2); await as(M); await react(pI); await as(P2); await react(pB)
await assert.rejects(basic(pB, pI), /Aguarde: Alvo/); await assert.rejects(end(pI), /não controla/)
await as(M); await end(pI); await as(P2); await basic(pB, pI); await end(pB)
await assert.rejects(basic(pB, pI), /Use Reagir/)
await turn(0, 3); await as(M); await react(pI); await as(P2); await react(pB)
await q1('update enemy_instances set hp_current = 0 where id = $1', [I]); await basic(pB, pA).catch((e) => assert.doesNotMatch(e.message, /Aguarde/))
await q1('update enemy_instances set hp_current = 900000 where id = $1', [I])
await turn(0, 4); await q1('insert into battle_reaction_bonus(participant_id, battle_session_id, extra, until_round) values ($1,$2,3,9)', [pB, S])
for (let i = 0; i < 4; i++) { await react(pB); await basic(pB, pI); await end(pB) }
await assert.rejects(react(pB), /Todas as reações/)
console.log('OK: fila de reação por ordem de chegada')

// 2. Jogador não mexe em PV/PE; lore, combate e mestre seguem funcionando.
await assert.rejects(web(P, 'update characters set hp_current = 999 where id = $1', [A]), /só mudam no combate/)
await assert.rejects(web(P, 'update characters set ep_current = 999 where id = $1', [A]), /só mudam no combate/)
await web(P, "update characters set lore = 'oi' where id = $1", [A]); assert.equal(await val('select lore from characters where id = $1', [A]), 'oi')
await web(M, 'update characters set hp_current = 700, ep_current = 300 where id = $1', [A]); assert.equal(await val('select ep_current from characters where id = $1', [A]), 300)
const hA = await ability(A, 'comum', 1, { effects: [eff()] }); await turn(0, 5)
await web(P, 'select combat_use_ability(gen_random_uuid(),$1,$2,$3)', [pA, hA, pI])
assert.ok(await val('select ep_current from characters where id = $1', [A]) < 300)
console.log('OK: PV/PE travados para o jogador, combate continua gastando')

// 3. Energia: 20% do máximo ao virar a rodada (300 + 3*100 + 5*8 = 640 -> 128).
await as(M); await q1('update characters set ep_current = 100 where id = $1', [A]); await turn(2, 6)
await web(M, 'select combat_next_turn($1, 2)', [S])
assert.equal(await val('select ep_current from characters where id = $1', [A]), 228)
console.log('OK: 20% de energia por rodada')

// 4. Métricas.
const ins = "insert into combat_metrics(id, result, summary) values ($1,'vitoria','{}')"
await assert.rejects(web(P, ins, [S]), /row-level security/)
await web(M, ins, [S])
assert.equal((await web(P, 'select * from combat_metrics')).rows.length, 1)
await web(P, 'delete from combat_metrics'); assert.equal((await web(P, 'select * from combat_metrics')).rows.length, 1)
await web(M, 'delete from combat_metrics'); assert.equal((await web(M, 'select * from combat_metrics')).rows.length, 0)
console.log('OK: Métricas: todos leem, só o mestre grava e exclui')

await db.exec(`reset test.uid`); await db.exec(sql(PATCH))
await db.exec(`create schema if not exists storage; create table if not exists storage.buckets (id text, public boolean)`)
const res = await db.exec(sql('99_verificar-instalacao.sql'))
for (const n of ['35', '36', '37', '38']) assert.equal(res[0].rows.find((r) => r['#'] === n).status, 'OK', n)
console.log('OK: patch reaplicável e conferência 99')
process.exit(0)
