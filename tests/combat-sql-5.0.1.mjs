// Teste da Beta 5.0.1 (reação de uma ação) em Postgres local (PGlite, em memória). Não toca no Supabase.
// Uso: node tests/combat-sql-5.0.1.mjs . <pasta-temporária>/node_modules/@electric-sql/pglite
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const [root, pglitePath] = process.argv.slice(2)
const { PGlite } = await import(pathToFileURL(path.join(pglitePath, 'dist/index.js')).href)
const db = new PGlite()
const sql = (f) => fs.readFileSync(path.join(root, 'supabase', f), 'utf8')
const PATCH = '42_beta-5.0.1-reacao-de-uma-acao.sql'
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
  create publication supabase_realtime;
`)
for (const f of fs.readdirSync(path.join(root, 'supabase')).filter((f) => /^\d\d_.*\.sql$/.test(f) && f.slice(0, 2) <= '42' && !/storage|musica|^99/.test(f)).sort()) await db.exec(sql(f))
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
  const who = await val(`select current_setting('test.uid', true)`); await as(M)
  const id = await val(`select create_structured_ability('character',$1,'H','',$2,$3,$4::jsonb)`, [owner, tier, level, JSON.stringify({ version: 1, ...definition })])
  await db.query(`update abilities set combat_enabled = true where id = $1`, [id]); await as(who)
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
const free = (id) => val('select combat_break_free($1)', [id])
const next = async () => { await as(M); const i = await val('select current_turn_index from battle_sessions where id = $1', [S]); return val('select combat_next_turn($1,$2)', [S, i]) }
const cond = (t, c, turns = 1) => q1(`insert into battle_effects(battle_session_id,target_participant_id,kind,attribute,amount,remaining_turns,condition_id,stacks,pct_hp,tick,flags)
  select $1,$2,'condicao','',0,$4,id,1,coalesce(pct_hp,0),tick,flags from combat_conditions where id = $3`, [S, t, c, turns])
const own = (t, c) => val('select own_turns from battle_effects where target_participant_id = $1 and condition_id = $2', [t, c])
const clear = () => q1('delete from battle_effects where battle_session_id = $1', [S])
const hp = (i = I) => val('select hp_current from enemy_instances where id = $1', [i])
const token = async (p) => val("insert into battle_tokens(battle_session_id,map_id,participant_id,label,x,y,size) values ($1,$2,$3,'t',0.5,0.5,0.06) returning id", [S, MAP, p])
const MAP = await val("insert into battle_maps(battle_session_id,name) values ($1,'m') returning id", [S]).catch((e) => { throw new Error('mapa: ' + e.message) })
const tA = await token(pA), tB = await token(pB), tI = await token(pI)
const move = (uid, t) => web(uid, 'select vtt_move_token($1, 0.4, 0.4)', [t])
const hA = await ability(A, 'comum', 1, { effects: [eff()] }), hB = await ability(B, 'comum', 1, { effects: [eff()] })
const cura = await ability(B, 'comum', 1, { effects: [eff({ kind: 'cura', scaler: 'intellect', target: 'ally' })] })
const ult = await ability(A, 'suprema', 1, { effects: [eff()] }), ult2 = await ability(A, 'suprema', 2, { effects: [eff()] })
const vital = (ab) => q1('select combat_use_ability(gen_random_uuid(),$1,$2,$3,null,true)', [pA, ab, pI])
const full = () => db.exec('update characters set ep_current = 600, hp_current = 700')


const arma = async (def, slot = 'arma') => {
  await as(M); await q1('delete from character_equipment'); await q1('delete from items')
  const id = await val(`insert into items(name,slot,category,definition) values ('Lâmina',$1,$2,$3::jsonb) returning id`, [slot, def.quality ?? 'regular', JSON.stringify({ traits: [], element: null, particulas: false, ...def })])
  await q1('insert into character_equipment(character_id,item_id,slot,quantity) values ($1,$2,$3,1)', [A, id, slot])
}
const reset = async (r) => { await clear(); await q1('delete from battle_actions'); await turn(0, r); await full(); await as(P) }
const hit = async (t = pI) => (await val('select combat_basic_attack(gen_random_uuid(),$1,$2)', [pA, t])).effects
const row = async (t, c) => (await q1('select own_turns, stacks, pct_hp::float8 as pct from battle_effects where target_participant_id = $1 and condition_id = $2', [t, c])).rows[0]
const weapon = (list) => list.filter((e) => e.weapon)

const ultB = await ability(B, 'suprema', 1, { effects: [eff()] })
const abertas = () => val('select count(*)::int from battle_reactions where not closed and turn_index = (select current_turn_index from battle_sessions where id = $1)', [S])
// Vez de Aya; Alvo clica antes de Bo. Cada um faz UMA ação e sai sozinho da fila.
await reset(1); await as(M); await react(pI); await as(P2); await react(pB)
await assert.rejects(basic(pB, pI), /Aguarde: Alvo/); await as(M); await basic(pI, pA); assert.equal(await abertas(), 1, 'Alvo saiu sozinho')
await assert.rejects(basic(pI, pA), /Use Reagir/); await as(P2); await assert.rejects(use(pB, ultB, pI), /Suprema/); assert.equal(await abertas(), 1, 'ação recusada não gasta a reação')
await web(P2, 'select vtt_move_token($1, 0.4, 0.4)', [tB]); await as(P2); await use(pB, hB, pI); assert.equal(await abertas(), 0)
await assert.rejects(basic(pB, pI), /Use Reagir/); await assert.rejects(use(pB, hB, pI), /Use Reagir/); await assert.rejects(web(P2, 'select vtt_move_token($1, 0.5, 0.5)', [tB]), /na sua vez ou reagindo/)
await as(P2); await assert.rejects(react(pB), /já usada/); await as(P); await use(pA, hA, pI); await hit()
// Boss: três reações, uma ação em cada. Desistir libera a fila.
await as(M); await db.exec("update enemies set tier = 'boss'"); await turn(0, 2)
for (let i = 0; i < 3; i++) { await react(pI); await basic(pI, pA); await full() }
await assert.rejects(react(pI), /Todas as reações/); await turn(0, 3); await react(pI); await as(P2); await react(pB); await as(M); await end(pI); await as(P2); await basic(pB, pI)
// Passar o turno limpa a fila.
await turn(0, 4); await react(pB); await next(); assert.equal(await abertas(), 0)
console.log('OK: uma ação por reação')
await db.exec('reset test.uid'); for (const f of ['39_beta-4.9-revisao-do-combate.sql', '40_beta-4.9.1-condicoes-da-arma.sql', '41_beta-5.0-custo-das-habilidades.sql', PATCH, PATCH]) await db.exec(sql(f))
await db.exec(`create schema if not exists storage; create table if not exists storage.buckets (id text, public boolean)`)
const res = await db.exec(sql('99_verificar-instalacao.sql'))
assert.equal(res[0].rows.find((r) => r['#'] === '42').status, 'OK')
assert.deepEqual(res[0].rows.filter((r) => r['#'] <= '42' && r.status !== 'OK' && !/storage|bucket|música|musica/i.test(r.item)).map((r) => r.item), [])
console.log('OK: patch reaplicável e conferência 99')
process.exit(0)
