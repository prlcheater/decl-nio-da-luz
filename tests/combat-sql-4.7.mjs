// Teste da Beta 4.7 (ação na reação, invocações, troca de turno) em Postgres local (PGlite, em memória). Não toca no Supabase.
// Uso: node tests/combat-sql-4.7.mjs . <pasta-temporária>/node_modules/@electric-sql/pglite
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const [root, pglitePath] = process.argv.slice(2)
const { PGlite } = await import(pathToFileURL(path.join(pglitePath, 'dist/index.js')).href)
const db = new PGlite()
const sql = (f) => fs.readFileSync(path.join(root, 'supabase', f), 'utf8')
const PATCH = '37_beta-4.7-reacao-com-acao-e-trocas.sql'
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

// 1. Todas as condições do catálogo entram sem erro.
for (const c of (await q1(`select id, attribute, amount from combat_conditions where kind <> 'particula'`)).rows) {
  await as(M)
  const h = await ability(A, 'comum', 1, { effects: [eff()], condicoes: [c.id] })
  await q1(`delete from battle_actions`)
  await as(P)
  await q1(`delete from battle_effects`)
  await use(pA, h, pI)
  if (c.attribute) {
    const e = (await q1(`select kind, amount from battle_effects where attribute = $1`, [c.attribute])).rows[0]
    assert.deepEqual(e, { kind: c.amount < 0 ? 'debuff' : 'buff', amount: Math.abs(c.amount) }, c.id)
  }
}
console.log('OK: todas as condições do catálogo entram (erro battle_effects_amount_ok)')
await as(M); await q1(`delete from battle_effects`); await q1(`delete from battle_actions`)

// 2. Reação com ação.
const hB = await ability(B, 'especial', 1, { effects: [eff()] }), ultB = await ability(B, 'suprema', 1, { effects: [eff()] })
await as(P2)
await assert.rejects(basic(pB, pI), /Use Reagir/)
await react(pB)
await assert.rejects(use(pB, ultB, pI), /Suprema/)
await use(pB, hB, pI)
await assert.rejects(use(pB, hB, pI), /já foi usada/)
await basic(pB, pI)
await assert.rejects(basic(pB, pI), /já foi usado/)
assert.equal(await val(`select count(*)::int from battle_actions where is_reaction`), 2)
await as(P); for (let i = 0; i < 5; i++) await basic(pA, pI)
await assert.rejects(basic(pA, pI), /Limite de 5/)
await turn(2, 1); await as(P2)
await use(pB, ultB, pI); for (let i = 0; i < 4; i++) await basic(pB, pI)
await assert.rejects(basic(pB, pI), /Limite de 5/)
await turn(0, 2); await react(pB); await turn(1, 2)
await assert.rejects(basic(pB, pI), /Use Reagir/)
await turn(0, 3); await react(pB); await q1(`update battle_sessions set summon_phase = $1`, [pA]); await basic(pB, pI)
console.log('OK: reação dá 1 básico + 1 habilidade, sem Suprema, fecha ao passar o turno e não gasta as 5 ações')

// 3. Invocações.
const counts = async (t) => (await q1(`select array_agg(combat_summon_count($1, l) order by l) a from generate_series(1,10) l`, [t])).rows[0].a.join('')
assert.deepEqual([await counts('comum'), await counts('especial'), await counts('suprema')], ['2222333344', '2223334445', '2233445566'])
await as(M); await turn(0, 4)
const MAP = await val(`insert into battle_maps(battle_session_id) values ($1) returning id`, [S])
await q1(`insert into battle_tokens(battle_session_id,map_id,participant_id,label,x,y,size) values ($1,$2,$3,'Aya',0.5,0.5,0.06)`, [S, MAP, pA])
const inv = await ability(A, 'comum', 1, { summonName: 'Drone', effects: [eff({ kind: 'invocacao', scaler: 'intellect', target: 'self', duration: 3 })] })
await as(P)
const names = async () => (await q1(`select name from battle_participants where summoner_participant_id = $1 order by created_at`, [pA])).rows.map((r) => r.name.replace('Drone ', '')).join('')
await use(pA, inv, pA); assert.equal(await names(), '12')
await use(pA, inv, pA); assert.equal(await names(), '1234')
await use(pA, inv, pA); assert.equal(await names(), '123456')
const r4 = await use(pA, inv, pA)
assert.equal(r4.effects[0].replaced, 2); assert.equal(await names(), '345612')
assert.equal(await val(`select count(*)::int from battle_tokens`), 7)
console.log('OK: invocações somam até 6, a mais antiga sai, quantidade por nível')

// 4. Troca de turno.
await turn(0, 5)
const ask = (from, to) => val(`select combat_swap_request($1,$2,$3)`, [S, to, from])
const answer = async (id, ok) => (await val(`select combat_swap_answer($1,$2)`, [id, ok])).status
await as(P2)
await assert.rejects(ask(pA, pB), /não controla/)
await assert.rejects(ask(pB, pI), /elementalistas/)
let sw = await ask(pB, pA) // fora da vez, com empate no meio da fila
await assert.rejects(answer(sw, true), /não é para você/)
await as(P)
assert.equal(await answer(sw, false), 'declined'); assert.equal(await order(), 'Aya,Alvo,Bo')
await as(P2); sw = await ask(pB, pA); await as(P)
assert.equal(await answer(sw, true), 'accepted'); assert.equal(await order(), 'Bo,Alvo,Aya')
await assert.rejects(ask(pA, pB), /já trocou/)
await turn(0, 6); await as(P2); await basic(pB, pI)
await assert.rejects(ask(pB, pA), /já agiu/)
await turn(1, 7); await as(P); await assert.rejects(ask(pA, pB), /já jogou/)
await turn(0, 8); sw = await ask(pA, pB); await turn(1, 8); await as(P2)
assert.equal(await answer(sw, true), 'expired')
assert.equal(await val(`select status from battle_turn_swaps where id = $1`, [sw]), 'cancelled')
console.log('OK: troca fora da vez, recusa, aceite com empate, limites e pedido vencido')

await db.exec(`reset test.uid`)
for (const f of ['35_beta-4.5-pericias-com-buff.sql', '36_beta-4.6-reacoes-extras.sql', PATCH, PATCH]) await db.exec(sql(f))
await db.exec(`create schema if not exists storage; create table if not exists storage.buckets (id text, public boolean)`)
const res = await db.exec(sql('99_verificar-instalacao.sql'))
for (const n of ['35', '36', '37']) assert.equal(res[0].rows.find((r) => r['#'] === n).status, 'OK', n)
console.log('OK: patch reaplicável e conferência 99')
process.exit(0)
