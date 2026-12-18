// Teste da Beta 4.9 (turno compartilhado, controle, condições, invocações) em Postgres local (PGlite, em memória). Não toca no Supabase.
// Uso: node tests/combat-sql-4.9.mjs . <pasta-temporária>/node_modules/@electric-sql/pglite
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const [root, pglitePath] = process.argv.slice(2)
const { PGlite } = await import(pathToFileURL(path.join(pglitePath, 'dist/index.js')).href)
const db = new PGlite()
const sql = (f) => fs.readFileSync(path.join(root, 'supabase', f), 'utf8')
const PATCH = '39_beta-4.9-revisao-do-combate.sql'
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
  create publication supabase_realtime;
`)
for (const f of fs.readdirSync(path.join(root, 'supabase')).filter((f) => /^\d\d_.*\.sql$/.test(f) && f.slice(0, 2) <= '39' && !/storage|musica|^99/.test(f)).sort()) await db.exec(sql(f))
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

// 1. Turno compartilhado com fila: vez de Aya; Alvo clicou antes de Bo. Os dois se movem; Bo só age depois do Alvo; Aya segue agindo.
assert.equal(await order(), 'Aya,Alvo,Bo')
await turn(0, 1)
await as(P2); await assert.rejects(basic(pB, pI), /Use Reagir/); await assert.rejects(move(P2, tB), /na sua vez ou reagindo/)
await as(M); await react(pI); await as(P2); await react(pB); await assert.rejects(react(pB), /Já está na fila/)
await move(P2, tB); await assert.rejects(use(pB, cura, pA), /Aguarde: Alvo/); await as(M); await basic(pI, pA); await as(P); await use(pA, hA, pI); await move(P, tA)
await as(P2); await assert.rejects(basic(pB, pI), /Aguarde: Alvo/)
// Quem perde a ação não segura a fila; quem conclui passa a vez.
await cond(pI, 'congelado'); await use(pB, cura, pA); await clear(); await assert.rejects(basic(pB, pI), /Aguarde: Alvo/); await as(M); await end(pI)
await as(P2); await basic(pB, pI); await assert.rejects(basic(pB, pI), /ataque básico desta reação/); await assert.rejects(use(pB, hB, pI), /habilidade desta reação/)
await move(P2, tB) // ainda dividindo o turno: continua podendo se mover
await end(pB); await assert.rejects(move(P2, tB), /na sua vez ou reagindo/)
await assert.rejects(react(pB), /já usada/)
// Comum 1, Elite 2, Boss 3.
for (const [tier, n] of [['comum', 1], ['elite', 2], ['boss', 3]]) { await db.exec(`update enemies set tier = '${tier}'`); assert.equal(await val('select combat_reaction_total($1, 1)', [pI]), n) }
await db.exec("update enemies set tier = 'comum'")
console.log('OK: turno compartilhado')

// 2. Enraizado e imobilizado só prendem o token; petrificado, congelado e atordoado tiram a ação. Espasmo não existe mais.
assert.equal(await val("select count(*)::int from combat_conditions where id = 'espasmo'"), 0)
for (const c of ['enraizado', 'imobilizacao']) {
  await clear(); await turn(0, 2); await cond(pA, c); await as(P); await full(); await use(pA, hA, pI); await q1('delete from battle_actions'); await basic(pA, pI); await q1('delete from battle_actions')
  await assert.rejects(move(P, tA), /Preso/, c)
}
for (const c of ['petrificacao', 'atordoamento', 'congelado']) {
  await clear(); await cond(pA, c, 5); assert.equal(await own(pA, c), 1); await as(P); await full()
  await assert.rejects(use(pA, hA, pI), /Incapacitado/, c); await assert.rejects(basic(pA, pI), /Incapacitado/); await assert.rejects(move(P, tA), /Preso/)
}
// O efeito acaba no fim do turno do alvo, deixa Firme e não renova.
await clear(); await turn(0, 2); await cond(pI, 'petrificacao'); await next(); assert.equal(await own(pI, 'petrificacao'), 1, 'vez dos outros não conta')
await next(); assert.equal(await own(pI, 'petrificacao'), undefined); assert.equal(await own(pI, 'firmeza'), 1)
await cond(pI, 'atordoamento'); assert.equal(await own(pI, 'atordoamento'), undefined, 'Firme resiste')
await cond(pI, 'enraizado'); assert.equal(await own(pI, 'enraizado'), 1, 'Firme não impede prender o token')
await next(); await next(); assert.equal(await own(pI, 'firmeza'), 1); await next(); assert.equal(await own(pI, 'firmeza'), undefined)
// Controle "atordoamento" na habilidade: vale 1 turno, mesmo com duração maior; reaplicar em quem está Firme resiste.
const stun = await ability(A, 'comum', 1, { effects: [eff({ kind: 'controle', state: 'atordoamento', duration: 3 })] })
await clear(); await turn(0, 2); await q1('delete from battle_actions'); await as(P); await full()
assert.equal((await use(pA, stun, pI)).effects[0].resisted, false); assert.equal(await own(pI, 'atordoamento'), 1)
await next(); await next(); await as(P); await turn(0, 3); await full(); assert.equal((await use(pA, stun, pI)).effects[0].resisted, true)
console.log('OK: controle')

// 3. Tentar se soltar.
const rate = async (tier, n = 400) => { await db.exec(`update enemies set tier = '${tier}'`); let ok = 0; await turn(1, 3); await as(M)
  for (let i = 0; i < n; i++) { await clear(); await q1('delete from battle_actions'); await cond(pI, 'enraizado'); const x = await free(pI); if (x.success) { ok++; assert.equal(await own(pI, 'enraizado'), undefined) } else assert.equal(await own(pI, 'enraizado'), 1) }
  return ok / n }
for (const [tier, p] of [['comum', 0.3], ['elite', 0.6], ['boss', 0.8]]) { const x = await rate(tier); assert.ok(Math.abs(x - p) < 0.09, tier + ' ' + x) }
await db.exec("update enemies set tier = 'comum'")
await clear(); await q1('delete from battle_actions'); await assert.rejects(free(pI), /Nada prende/)
await turn(1, 4); await cond(pI, 'petrificacao'); let x = await free(pI)
if (!x.success) await assert.rejects(free(pI), /Já tentou/)
// Fora da vez: preso espera; petrificado gasta a reação.
await clear(); await turn(0, 5); await cond(pI, 'enraizado'); await assert.rejects(free(pI), /Reaja ou espere/)
await clear(); await cond(pI, 'petrificacao'); await assert.rejects(react(pI), /Incapacitado/); x = await free(pI)
if (x.success) await basic(pI, pA); else await assert.rejects(basic(pI, pA), /Use Reagir/)
await assert.rejects(react(pI), /Reação já usada|Já está na fila|Incapacitado/)
console.log('OK: tentar se soltar')

// 4. Dano contínuo: 1 acúmulo por uso, uma vez por turno do alvo.
const ven = await ability(A, 'comum', 1, { effects: [eff()], condicoes: ['veneno'] })
await clear(); await turn(0, 6); await as(P); await full(); await use(pA, ven, pI)
const row = async (c) => (await q1('select stacks, own_turns, remaining_turns, pct_hp from battle_effects where target_participant_id = $1 and condition_id = $2', [pI, c])).rows[0]
assert.deepEqual({ ...(await row('veneno')), pct_hp: 0 }, { stacks: 1, own_turns: 4, remaining_turns: null, pct_hp: 0 })
let before = await hp(); await next(); assert.equal(await hp(), before, 'vez da Aya não cobra do Alvo')
await next(); assert.ok(await hp() < before); before = await hp(); await next(); assert.equal(await hp(), before)
await as(P); await full(); await use(pA, ven, pI); assert.equal((await row('veneno')).stacks, 2); assert.equal((await row('veneno')).own_turns, 4)
// Total de um uso isolado: entre 5% e 25% da vida.
const total = async (c) => { await clear(); await q1('update enemy_instances set hp_current = 700 where id = $1', [I]); await turn(1, 7); await cond(pI, c, await val('select turns from combat_conditions where id = $1', [c])); for (let i = 0; i < 18; i++) await next(); return (700 - await hp()) / 700 }
for (const c of ['veneno', 'sangramento', 'queimadura', 'germinacao', 'hipotermia', 'esmagamento', 'esporos', 'crepitacao', 'drenagem', 'julgamento', 'afogamento', 'eletrocucao']) { const t = await total(c); console.log('   ', c, (t * 100).toFixed(0) + '%'); assert.ok(t >= 0.03 && t <= 0.25, c + ' ' + t) }
// Barreira segura o contínuo, menos o Julgamento. Dura 2 turnos do dono.
const barrier = (p) => q1("insert into battle_effects(battle_session_id,target_participant_id,kind,attribute,amount) values ($1,$2,'barreira','',500)", [S, p])
await clear(); await turn(1, 8); await barrier(pI); await cond(pI, 'veneno', 4); before = await hp(); await next(); assert.equal(await hp(), before)
await clear(); await turn(1, 9); await barrier(pI); await cond(pI, 'julgamento', 2); before = await hp(); await next(); assert.ok(await hp() < before)
const bar = () => val("select count(*)::int from battle_effects where kind = 'barreira'"); assert.equal(await bar(), 1); await next(); await next(); await next(); assert.equal(await bar(), 0)
console.log('OK: dano contínuo e barreira')

// 5. Condições que não faziam nada. Habilidade antiga com espasmo segue funcionando.
const velha = await ability(A, 'comum', 1, { effects: [eff({ element: 'Élix' })], condicoes: ['espasmo', 'veneno'] })
await clear(); await turn(0, 10); await as(P); await full(); await use(pA, velha, pI); assert.equal(await own(pI, 'veneno'), 4); assert.equal(await own(pI, 'espasmo'), undefined); await q1('delete from battle_actions')
await q1('update enemy_instances set hp_current = 900000 where id = $1', [I])
const avg = async (fn, n = 60) => { let t = 0; for (let i = 0; i < n; i++) t += await fn(); return t / n }
const core = async () => { const r = await val('select combat_hit($1,$2,1000)', [pA, pI]); return r.raw }
await db.exec('update enemies set agility = 0'); await clear(); assert.equal(await avg(core, 5), 1000)
await cond(pI, 'fragilidade', 2); assert.equal(await avg(core, 3), 1100)
await clear(); await cond(pA, 'enfraquecimento', 2); assert.equal(await avg(core, 3), 900)
await clear(); await q1('update characters set hp_current = 100 where id = $1', [A]); assert.equal(await val('select combat_heal($1, 100)', [pA]), 100)
await cond(pA, 'maldicao', 3); assert.equal(await val('select combat_heal($1, 100)', [pA]), 50); await cond(pA, 'brasa', 2); assert.equal(await val('select combat_heal($1, 100)', [pA]), 0)
await clear(); await turn(0, 10); await as(P); await full(); await cond(pA, 'sobrecarga', 2)
assert.equal((await use(pA, hA, pI)).cost, Math.round(Math.round(640 * 0.1) * 1.25))
// Hipotermia: debuff e dano juntos. Condição benéfica em golpe vai para quem usa.
const mix = await ability(A, 'comum', 1, { effects: [eff({ element: 'Glácis' })], condicoes: ['hipotermia'] })
await clear(); await use(pA, mix, pI); assert.equal(await val("select count(*)::int from battle_effects where target_participant_id = $1 and (kind = 'debuff' or condition_id = 'hipotermia')", [pI]), 2)
const reg = await ability(A, 'comum', 1, { effects: [eff()], condicoes: ['regeneracao'] }); await q1('delete from battle_actions')
await clear(); await use(pA, reg, pI); assert.equal(await own(pA, 'regeneracao'), 3); assert.equal(await own(pI, 'regeneracao'), undefined)
// Esquiva: 3% por ponto, teto 30%, some quando preso.
await clear(); await db.exec('update enemies set agility = 10'); let d = 0; for (let i = 0; i < 400; i++) if ((await val('select combat_hit($1,$2,1000)', [pA, pI])).dodged) d++
assert.ok(Math.abs(d / 400 - 0.3) < 0.08, 'esquiva ' + d / 400)
await cond(pI, 'enraizado'); for (let i = 0; i < 30; i++) assert.equal((await val('select combat_hit($1,$2,1000)', [pA, pI])).dodged, false)
console.log('OK: condições e esquiva')

// 6. Ponto vital e Suprema uma vez por rodada; quem caiu não age.
await clear(); await q1('delete from battle_actions'); await turn(0, 11); await as(P); await full(); await vital(hA); await assert.rejects(vital(hA), /Ponto vital já usado/); await use(pA, hA, pI)
await use(pA, ult, pI); await assert.rejects(use(pA, ult2, pI), /Só uma Suprema/); await turn(0, 12); await use(pA, ult2, pI); await full(); await vital(hA)
await turn(0, 13); await q1('update characters set hp_current = 0 where id = $1', [A]); await assert.rejects(basic(pA, pI), /caiu não age/); await full()
console.log('OK: limites por rodada')

// 7. Invocações: 2 turnos x 3 na fila = 6 passadas, como buff/debuff; sem sobrepor; regeneração funciona.
const inv = await ability(A, 'comum', 1, { effects: [eff({ kind: 'invocacao', scaler: 'intellect', target: 'self', duration: 2 })], summonName: 'Marionete' })
await turn(0, 14); await as(P); await use(pA, inv, pA); await use(pA, inv, pA); await use(pA, inv, pA); await use(pA, inv, pA)
const sums = async () => (await q1('select p.id, p.name, p.summon_turns, t.x, t.y from battle_participants p left join battle_tokens t on t.participant_id = p.id where p.summoner_participant_id = $1 order by p.name', [pA])).rows
let ss = await sums(); assert.equal(ss.length, 6); assert.equal(new Set(ss.map((r) => r.name)).size, 6); assert.equal(new Set(ss.map((r) => r.x.toFixed(3) + r.y.toFixed(3))).size, 6, JSON.stringify(ss)); assert.ok(ss.every((r) => r.summon_turns === 6))
await q1('update battle_participants set summon_hp = 10 where id = $1', [ss[0].id]); await cond(ss[0].id, 'regeneracao', 3)
const round = async () => { let g = []; const r0 = await val('select round_number from battle_sessions where id = $1', [S]); do { const r = await next(); g = g.concat(r.summons_gone ?? []) } while (await val('select round_number from battle_sessions where id = $1', [S]) === r0); return g }
assert.equal((await round()).length, 0); assert.ok(await val('select summon_hp from battle_participants where id = $1', [ss[0].id]) > 10)
assert.equal((await round()).length, 0); assert.equal((await sums()).length, 6); assert.equal((await round()).length, 6); assert.equal((await sums()).length, 0)
console.log('OK: invocações')

// 8. Jogador não chama função interna.
for (const f of ['combat_heal($1, 10)', 'combat_damage_core($1, 10, false, false)']) await assert.rejects(web(P, 'select ' + f, [pA]), /permission denied/)
await db.exec('reset test.uid'); await db.exec(sql(PATCH))
await db.exec(`create schema if not exists storage; create table if not exists storage.buckets (id text, public boolean)`)
const res = await db.exec(sql('99_verificar-instalacao.sql'))
assert.ok(res[0].rows.some((r) => r['#'] === '39'))
assert.deepEqual(res[0].rows.filter((r) => r['#'] <= '39' && r.status !== 'OK' && !/storage|bucket|música|musica/i.test(r.item)).map((r) => r.item), [])
console.log('OK: patch reaplicável e conferência 99')
process.exit(0)
