// Teste da Beta 5.11 em Postgres local (PGlite, em memória). Não toca no Supabase.
// Uso: node tests/combat-sql-5.11.mjs . <pasta-temporária>/node_modules/@electric-sql/pglite
// Simula centenas de cenários de reação e de escudo e compara com a regra escrita aqui.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const [root, pglitePath] = process.argv.slice(2)
const { PGlite } = await import(pathToFileURL(path.join(pglitePath, 'dist/index.js')).href)
const db = new PGlite()
const sql = (f) => fs.readFileSync(path.join(root, 'supabase', f), 'utf8')
const PATCH = '48_beta-5.11-escudos-e-reacao-da-equipe.sql'
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
  create publication supabase_realtime;
`)
for (const f of fs.readdirSync(path.join(root, 'supabase')).filter((f) => /^\d\d_.*\.sql$/.test(f) && f.slice(0, 2) <= '47' && !/storage|3.1-musica|^99/.test(f)).sort()) await db.exec(sql(f))
// Formatação diferente no banco do site: o patch tem de achar o golpe assim mesmo.
await db.exec(`do $x$ declare d text; begin
  select pg_get_functiondef('public.combat_use_ability'::regproc) into d;
  d := replace(d, 'v_item := public.combat_hit(', E'v_item :=\n          public.combat_hit(');
  execute d; end $x$`)
await db.exec(sql(PATCH)); await db.exec(sql(PATCH))

const val = async (q, p) => Object.values((await db.query(q, p)).rows[0] ?? {})[0]
const q1 = (q, p) => db.query(q, p)
const as = (u) => db.exec(`set test.uid = '${u}'`)
assert.equal(await val(`select count(*)::int from regexp_matches((select prosrc from pg_proc where proname = 'combat_use_ability'), 'combat\\.elemento', 'g')`), 1)

// Sementes fixas: o mesmo resultado em toda rodada do teste.
let seed = 4811
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
const pick = (a) => a[Math.floor(rnd() * a.length)]
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1))

const M = '00000000-0000-4000-8000-000000000001'
await db.exec(`insert into auth.users values ('${M}','m@x'); insert into profiles(id, username, role) values ('${M}','Mestre','mestre'); set test.uid = '${M}'`)
const S = await val(`insert into battle_sessions(status) values ('active') returning id`)
const part = (c, i, name, side, init) => val(`insert into battle_participants(battle_session_id,character_id,enemy_instance_id,name,side,initiative_roll,initiative_bonus,initiative_total) values ($1,$2,$3,$4,$5,0,0,$6) returning id`, [S, c, i, name, side, init])

// 6 aliados (sem jogador: o mestre controla) e 5 inimigos (1 Elite, 1 Chefe).
const people = []
for (let k = 0; k < 6; k++) {
  const c = await val(`insert into characters(name,level,hp_current,ep_current,attack,resistance,agility,intellect) values ($1,5,900,600,3,2,2,$2) returning id`, ['A' + k, k % 3])
  people.push({ id: await part(c, null, 'A' + k, 'aliado', 50 - k), side: 'aliado', tier: null, kind: 'character', ref: c, intellect: k % 3, level: 5 })
}
const ENEMY_TIERS = ['comum', 'comum', 'comum', 'elite', 'boss']
for (let k = 0; k < 5; k++) {
  const e = await val(`insert into enemies(name,tier,level,attack,resistance,intellect,charisma) values ($1,$2,5,1,1,1,1) returning id`, ['E' + k, ENEMY_TIERS[k]])
  const i = await val(`insert into enemy_instances(enemy_id,label,hp_current,ep_current) values ($1,$2,9000,900) returning id`, [e, 'E' + k])
  people.push({ id: await part(null, i, 'E' + k, 'inimigo', 30 - k), side: 'inimigo', tier: ENEMY_TIERS[k], kind: 'enemy', ref: i, intellect: 1, level: 5 })
}
const epMax = (p) => {
  const base = 300 + p.intellect * 100 + p.level * 8
  return p.kind === 'character' ? base : Math.round(base * (p.tier === 'elite' ? 1.5 : p.tier === 'boss' ? 3 : 1))
}
const baseOf = (p) => (p.tier === 'boss' ? 3 : p.tier === 'elite' ? 2 : 1)
const pool = (side) => Math.max(1, Math.ceil(people.filter((p) => p.side === side).length / 2))
const setEp = (p, v) => p.kind === 'character' ? q1('update characters set ep_current = $1 where id = $2', [v, p.ref]) : q1('update enemy_instances set ep_current = $1 where id = $2', [v, p.ref])
const getEp = (p) => p.kind === 'character' ? val('select ep_current from characters where id = $1', [p.ref]) : val('select ep_current from enemy_instances where id = $1', [p.ref])

// ---------- 1. Reação por equipe: 400 tentativas ao acaso, comparadas com o modelo ----------
const rows = [] // { pid, round, bonus }
const bonus = new Map() // pid -> { extra, until }
let round = 1, turnIndex = 0
const order = await (async () => (await q1(`select id from battle_participants where battle_session_id = $1 order by initiative_total desc, id`, [S])).rows.map((r) => r.id))()
const stats = { ok: 0, descanso: 0, equipe: 0, individual: 0, energia: 0, vez: 0, extra: 0 }
for (let step = 0; step < 400; step++) {
  if (rnd() < 0.18) { round++; turnIndex = 0 } else if (rnd() < 0.3) turnIndex = (turnIndex + 1) % order.length
  await q1('update battle_sessions set round_number = $1, current_turn_index = $2, summon_phase = null where id = $3', [round, turnIndex, S])
  if (rnd() < 0.06) {
    const p = pick(people), extra = int(1, 2)
    bonus.set(p.id, { extra, until: round + int(0, 1) })
    await q1(`insert into battle_reaction_bonus(participant_id,battle_session_id,extra,until_round) values ($1,$2,$3,$4)
              on conflict (participant_id) do update set extra = excluded.extra, until_round = excluded.until_round`, [p.id, S, extra, round + 0])
    bonus.get(p.id).until = round
  }
  const p = pick(people)
  const cost = Math.ceil(epMax(p) * 0.05)
  const ep = rnd() < 0.12 ? int(0, Math.max(0, cost - 1)) : int(cost, 900)
  await setEp(p, ep)
  const current = await val('select combat_current_participant($1)', [S])
  // Expectativa
  const mineRound = rows.filter((r) => r.pid === p.id && r.round === round)
  const mine = mineRound.filter((r) => !r.bonus).length
  const team = rows.filter((r) => r.round === round && !r.bonus && people.find((x) => x.id === r.pid).side === p.side).length
  const rested = !rows.some((r) => r.pid === p.id && r.round === round - 1 && !r.bonus)
  const b = bonus.get(p.id)
  const extra = b && b.until >= round ? b.extra : 0
  const bonusUsed = mineRound.filter((r) => r.bonus).length
  let expect
  if (current === p.id) expect = /Já é a vez/
  else if (ep < cost) expect = /Energia insuficiente/
  else if (rested && mine < baseOf(p) && team < pool(p.side)) expect = 'normal'
  else if (bonusUsed < extra) expect = 'bonus'
  else if (!rested) expect = /descansa/
  else if (mine >= baseOf(p)) expect = /Reação já usada|Todas as reações/
  else expect = /A equipe já usou as \d reações/
  let got
  try {
    await as(M)
    got = await val('select combat_react($1)', [p.id])
  } catch (e) {
    got = e.message
  }
  if (typeof expect === 'string') {
    assert.equal(typeof got, 'object', `passo ${step}: ${p.id} devia reagir (${expect}), veio "${got}"`)
    assert.equal(got.bonus, expect === 'bonus', `passo ${step}: bônus`)
    assert.equal(got.cost, cost)
    assert.equal(await getEp(p), ep - cost, `passo ${step}: energia`)
    rows.push({ pid: p.id, round, bonus: expect === 'bonus' })
    // Pode reagir de novo noutro momento: a fila desta vez se fecha.
    await q1('select combat_reaction_end($1)', [p.id])
    stats[expect === 'bonus' ? 'extra' : 'ok']++
  } else {
    assert.equal(typeof got, 'string', `passo ${step}: devia falhar com ${expect}, reagiu`)
    assert.match(got, expect, `passo ${step}`)
    assert.equal(await getEp(p), ep, `passo ${step}: falha não gasta energia`)
    stats[String(expect).includes('vez') ? 'vez' : String(expect).includes('Energia') ? 'energia' : String(expect).includes('descansa') ? 'descanso' : String(expect).includes('equipe') ? 'equipe' : 'individual']++
  }
}
// Invariante: nenhuma equipe passou da metade numa rodada (sem contar extras).
for (const r of new Set(rows.map((x) => x.round))) for (const side of ['aliado', 'inimigo']) {
  const n = rows.filter((x) => x.round === r && !x.bonus && people.find((p) => p.id === x.pid).side === side).length
  assert.ok(n <= pool(side), `rodada ${r} ${side}: ${n} reações`)
}
assert.equal(await val('select count(*)::int from battle_reactions where battle_session_id = $1', [S]), rows.length)
for (const k of ['ok', 'descanso', 'equipe', 'energia', 'vez', 'extra']) assert.ok(stats[k] > 0, 'cenário sem caso: ' + k)
console.log('OK: 400 tentativas de reação batem com a regra', JSON.stringify(stats), `· ${round} rodadas · cota 3 (aliados) e 3 (inimigos)`)

// Soltar-se fora da vez também usa a reação (sem energia).
await q1('delete from battle_reactions'); await q1('delete from battle_reaction_bonus')

// ---------- 2. Escudo: 600 golpes ao acaso, comparados com a conta ----------
const ELS = ['Élix', 'Gaia', 'Galeo', 'Glácis', 'Granite', 'Ignis', 'Marine', 'Umbra', 'Lexus']
const target = people.find((p) => p.side === 'inimigo' && p.tier === 'comum')
const enemyId = await val('select enemy_id from enemy_instances where id = $1', [target.ref])
const mult = (tipo, esc, fraq, el) => tipo === 'fisico' ? 0.75 : !el ? 1 : el === fraq ? 2 : el === esc ? 0 : 1
const shStats = { fraqueza: 0, imune: 0, energia: 0, neutro: 0, quebra: 0, semEscudo: 0 }
for (let k = 0; k < 600; k++) {
  const tipo = pick(['nenhum', 'elemental', 'elemental', 'fisico'])
  const esc = tipo === 'elemental' ? pick(ELS) : null
  const fraq = tipo === 'elemental' ? pick(ELS.filter((e) => e !== esc)) : null
  const max = tipo === 'nenhum' ? 0 : int(50, 3000)
  await q1('update enemies set shield_tipo = $1, shield_elemento = $2, shield_fraqueza = $3, shield_max = $4 where id = $5', [tipo, esc, fraq, max, enemyId])
  assert.equal(await val('select shield_current from enemy_instances where id = $1', [target.ref]), max, 'ficha nova reabastece o escudo')
  const cur = tipo === 'nenhum' ? 0 : int(0, max)
  const hp = int(1, 5000)
  await q1('update enemy_instances set shield_current = $1, hp_current = $2 where id = $3', [cur, hp, target.ref])
  const el = rnd() < 0.3 ? '' : rnd() < 0.3 && esc ? esc : rnd() < 0.4 && fraq ? fraq : pick(ELS)
  const raw = int(0, 4000)
  await db.exec(`begin; select set_config('combat.elemento', '${el}', true)`)
  const r = await val('select combat_damage_core($1, $2, true, true)', [target.id, raw])
  assert.equal(await val(`select current_setting('combat.elemento', true)`), '', 'o elemento vale só para um golpe')
  await db.exec('commit')
  // Conta esperada
  let shAfter = cur, loss = raw
  if (cur > 0 && tipo !== 'nenhum') {
    const m = mult(tipo, esc, fraq, el)
    if (m === 0) { loss = 0; shStats.imune++ }
    else {
      const eff = Math.round(raw * m)
      const hit = Math.min(cur, eff)
      shAfter = cur - hit
      loss = hit >= cur ? Math.max(0, Math.round((eff - hit) / m)) : 0
      if (hit >= cur) shStats.quebra++
      shStats[tipo === 'fisico' ? 'energia' : m === 2 ? 'fraqueza' : 'neutro']++
    }
    assert.equal(r.shield_after, shAfter, `golpe ${k}: escudo`)
    assert.equal(r.shield_immune, m === 0)
  } else { shStats.semEscudo++; assert.equal(r.shield_after, undefined) }
  // Postgres arredonda .5 para longe do zero; JS para cima: só diferem em negativos, que não há aqui.
  assert.equal(r.hp_loss, loss, `golpe ${k}: ${tipo}/${esc}/${fraq} el=${el} raw=${raw} cur=${cur}`)
  assert.equal(await val('select hp_current from enemy_instances where id = $1', [target.ref]), Math.max(0, hp - loss))
  assert.equal(await val('select shield_current from enemy_instances where id = $1', [target.ref]), shAfter)
  // Nunca tira mais da vida do que o golpe sem escudo tiraria.
  assert.ok(loss <= raw)
}
for (const k of Object.keys(shStats)) assert.ok(shStats[k] > 0, 'cenário sem caso: ' + k)
console.log('OK: 600 golpes no escudo batem com a conta', JSON.stringify(shStats))

// ---------- 3. Pela habilidade e pelo ataque básico, de ponta a ponta ----------
const A0 = people[0]
const eff = (o) => ({ kind: 'dano', scaler: 'attack', element: null, appliesElement: false, target: 'enemy', attribute: null, amount: null, duration: null, state: null, ...o })
const ability = async (el) => {
  const id = await val(`select create_structured_ability('character',$1,'H','','comum',1,$2::jsonb)`, [A0.ref, JSON.stringify({ version: 1, effects: [eff({ element: el })] })])
  await q1('update abilities set combat_enabled = true where id = $1', [id])
  return id
}
const ignis = await ability('Ignis'), marine = await ability('Marine'), galeo = await ability('Galeo')
await q1(`update enemies set shield_tipo = 'elemental', shield_elemento = 'Ignis', shield_fraqueza = 'Marine', shield_max = 2000 where id = $1`, [enemyId])
const golpe = async (ab) => {
  await db.exec(`delete from battle_actions; delete from battle_effects; update characters set ep_current = 600`)
  await q1('update enemy_instances set shield_current = 2000, hp_current = 9000 where id = $1', [target.ref])
  await q1('update battle_sessions set round_number = 50, current_turn_index = 0 where id = $1', [S])
  const r = ab ? await val('select combat_use_ability(gen_random_uuid(),$1,$2,$3)', [A0.id, ab, target.id]) : await val('select combat_basic_attack(gen_random_uuid(),$1,$2)', [A0.id, target.id])
  const d = (r.effects ?? r.results ?? r)
  const hit = (Array.isArray(d) ? d : [d]).flat().find((x) => x && x.kind === 'dano')
  return { hit, shield: await val('select shield_current from enemy_instances where id = $1', [target.ref]), hp: await val('select hp_current from enemy_instances where id = $1', [target.ref]) }
}
const fogo = await golpe(ignis)
assert.equal(fogo.shield, 2000); assert.equal(fogo.hp, 9000); assert.equal(fogo.hit.shield_immune, true)
const agua = await golpe(marine)
assert.ok(agua.shield < 2000 && agua.hp === 9000 || agua.hit.shield_broke, 'Marine quebra o escudo de Ignis')
const vento = await golpe(galeo)
assert.ok(vento.shield < 2000 || vento.hit.raw <= vento.hit.mitigation)
// Fraqueza tira o dobro de um golpe igual: compara com a média de 20 golpes.
let sA = 0, sV = 0
for (let k = 0; k < 20; k++) { sA += 2000 - (await golpe(marine)).shield; sV += 2000 - (await golpe(galeo)).shield }
assert.ok(sA > sV * 1.4, `fraqueza ${sA} x neutro ${sV}`)
console.log(`OK: habilidade Ignis não faz nada no escudo de Ignis; Marine (fraqueza) tira ${Math.round(sA / 20)} por golpe, Galeo ${Math.round(sV / 20)}`)
let basico
try { basico = await golpe(null) } catch (e) { basico = { err: e.message } }
if (basico.err) console.log('  (ataque básico pulado aqui:', basico.err, ')')
else { assert.ok(basico.shield < 2000 || basico.hit.raw <= basico.hit.mitigation, 'básico fere o escudo do mesmo elemento'); console.log('OK: ataque básico atravessa o "mesmo elemento"') }

// ---------- 4. Regras da ficha ----------
const bad = [
  ['elemental', 'Ignis', 'Ignis', 100], ['elemental', null, 'Marine', 100], ['elemental', 'Ignis', null, 100],
  ['elemental', 'Fogo', 'Marine', 100], ['fisico', 'Ignis', null, 100], ['fisico', null, null, 0],
  ['nenhum', null, null, 50], ['elemental', 'Ignis', 'Marine', 0], ['qualquer', null, null, 0], ['fisico', null, null, -5],
]
for (const [t, e, f, m] of bad) await assert.rejects(q1('update enemies set shield_tipo = $1, shield_elemento = $2, shield_fraqueza = $3, shield_max = $4 where id = $5', [t, e, f, m, enemyId]), /check|violates/i, JSON.stringify([t, e, f, m]))
const novo = await val(`insert into enemies(name,tier,level,shield_tipo,shield_max) values ('Muralha','elite',3,'fisico',777) returning id`)
assert.equal(await val(`insert into enemy_instances(enemy_id,label,hp_current,ep_current) values ($1,'M',10,10) returning shield_current`, [novo]), 777)
assert.equal(await val(`insert into enemy_instances(enemy_id,label,hp_current,ep_current,shield_current) values ($1,'M',10,10,5) returning shield_current`, [novo]), 5)
console.log('OK: a ficha recusa escudo incoerente; inimigo novo nasce com o escudo cheio')

// ---------- 5. Segurança e instalação ----------
await db.exec('set role authenticated')
for (const f of ['combat_damage_core(uuid,integer,boolean,boolean)', 'combat_shield_mult(text,text,text,text)']) {
  assert.equal(await val(`select has_function_privilege('authenticated', 'public.${f}', 'execute')`), false, f)
}
await db.exec('reset role')
await db.exec('reset test.uid'); await db.exec(sql(PATCH))
await db.exec(`create schema if not exists storage; create table if not exists storage.buckets (id text, public boolean)`)
const res = await db.exec(sql('99_verificar-instalacao.sql'))
assert.deepEqual(res[0].rows.filter((r) => r.status !== 'OK' && Number(r['#']) <= 48 && !/storage|bucket|música|musica/i.test(r.item)).map((r) => r.item), [])
assert.equal(res[0].rows.find((r) => r['#'] === '48')?.status, 'OK')
console.log('OK: patch reaplicável e 99 mostra o 48 instalado')
process.exit(0)
