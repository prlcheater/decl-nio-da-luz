// Teste da Beta 5.10 em Postgres local (PGlite, em memória). Não toca no Supabase.
// Uso: node tests/combat-sql-5.10.mjs . <pasta-temporária>/node_modules/@electric-sql/pglite
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const [root, pglitePath] = process.argv.slice(2)
const { PGlite } = await import(pathToFileURL(path.join(pglitePath, 'dist/index.js')).href)
const db = new PGlite()
const sql = (f) => fs.readFileSync(path.join(root, 'supabase', f), 'utf8')
const PATCH = '47_beta-5.10-reacoes-curas-e-objetivos.sql'
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
  create publication supabase_realtime;
`)
for (const f of fs.readdirSync(path.join(root, 'supabase')).filter((f) => /^\d\d_.*\.sql$/.test(f) && f.slice(0, 2) <= '46' && !/storage|3.1-musica|^99/.test(f)).sort()) await db.exec(sql(f))
// O banco do site tinha a função escrita com outra formatação: o patch tem de achar o trecho assim mesmo.
await db.exec(`do $x$ declare d text; begin
  select pg_get_functiondef('public.combat_use_ability'::regproc) into d;
  d := replace(d, E'excluded.amount),\n                remaining_turns', E'excluded.amount),\n        remaining_turns');
  d := replace(d, 'greatest(battle_effects.amount, excluded.amount)', 'greatest( battle_effects.amount,excluded.amount )');
  execute d; end $x$`)
assert.equal(await (async () => Object.values((await db.query(`select prosrc like '%greatest( battle_effects.amount,excluded.amount )%' as ok from pg_proc where proname = 'combat_use_ability'`)).rows[0])[0])(), true)
// O banco do mestre estava sem a função: some com ela e o patch tem de trazer de volta.
await db.exec('drop function public.combat_reaction_head(uuid)')
await db.exec(sql(PATCH)); await db.exec(sql(PATCH))

const val = async (q, p) => Object.values((await db.query(q, p)).rows[0] ?? {})[0]
const q1 = (q, p) => db.query(q, p)
const as = (u) => db.exec(`set test.uid = '${u}'`)
const M = '00000000-0000-4000-8000-000000000001', P = '00000000-0000-4000-8000-000000000002', P2 = '00000000-0000-4000-8000-000000000003'
await db.exec(`insert into auth.users values ('${M}','m@x'),('${P}','a@x'),('${P2}','b@x');
  insert into profiles(id, username, role) values ('${M}','Mestre','mestre'),('${P}','Aya','player'),('${P2}','Bo','player'); set test.uid = '${M}'`)
const A = await val(`insert into characters(user_id,name,level,hp_current,ep_current,attack,resistance,agility,intellect) values ('${P}','Aya',5,100,100,4,2,3,3) returning id`)
const B = await val(`insert into characters(user_id,name,level,hp_current,ep_current,attack,resistance,agility,intellect) values ('${P2}','Bo',5,900,600,2,2,2,2) returning id`)
const E = await val(`insert into enemies(name,tier,level,attack,resistance,intellect,charisma) values ('Alvo','comum',5,1,1,1,1) returning id`)
const I = await val(`insert into enemy_instances(enemy_id,label,hp_current,ep_current) values ('${E}','Alvo',900000,600) returning id`)
const I2 = await val(`insert into enemy_instances(enemy_id,label,hp_current,ep_current) values ('${E}','Alvo 2',900000,600) returning id`)
const S = await val(`insert into battle_sessions(status) values ('active') returning id`)
const part = (c, i, name, side, init) => val(`insert into battle_participants(battle_session_id,character_id,enemy_instance_id,name,side,initiative_roll,initiative_bonus,initiative_total) values ($1,$2,$3,$4,$5,0,0,$6) returning id`, [S, c, i, name, side, init])
const pA = await part(A, null, 'Aya', 'aliado', 12), pI = await part(null, I, 'Alvo', 'inimigo', 9), pB = await part(B, null, 'Bo', 'aliado', 8), pI2 = await part(null, I2, 'Alvo 2', 'inimigo', 7)
const eff = (o) => ({ kind: 'dano', scaler: 'attack', element: null, appliesElement: false, target: 'enemy', attribute: null, amount: null, duration: null, state: null, ...o })
const ability = async (owner, tier, level, definition) => {
  await as(M)
  const id = await val(`select create_structured_ability('character',$1,'H','',$2,$3,$4::jsonb)`, [owner, tier, level, JSON.stringify({ version: 1, ...definition })])
  await q1(`update abilities set combat_enabled = true where id = $1`, [id])
  return id
}
const turn = (i, r) => q1(`update battle_sessions set current_turn_index = $1, round_number = $2, summon_phase = null where id = $3`, [i, r, S])
const full = () => db.exec('delete from battle_actions; update characters set ep_current = 600, hp_current = 700; update enemy_instances set hp_current = 900000')
const use = async (actor, ab, target) => { await full(); await as(actor === pA ? P : P2); return val(`select combat_use_ability(gen_random_uuid(),$1,$2,$3)`, [actor, ab, target]) }
const clear = () => q1('delete from battle_effects where battle_session_id = $1', [S])

assert.ok(await val(`select to_regprocedure('public.combat_reaction_head(uuid)') is not null`))
await db.exec('set role authenticated'); await assert.rejects(db.query(`select combat_reaction_head('${S}')`), /permission denied/); await db.exec('reset role')

// 1. Reação: Bo reage na vez da Aya e usa habilidade (antes: "combat_reaction_head does not exist").
const golpeB = await ability(B, 'comum', 1, { effects: [eff()] })
await turn(0, 1); await as(P2)
await q1('select combat_react($1)', [pB])
const r1 = await use(pB, golpeB, pI)
assert.equal(r1.effects[0].kind, 'dano')
console.log('OK: reação fora da vez usa habilidade')

// 2. Cura nova: tier e nível mandam; atributo soma pouco.
const curaB1 = await ability(B, 'comum', 1, { effects: [eff({ kind: 'cura', scaler: 'intellect', target: 'ally' })] })
const curaB10 = await ability(B, 'comum', 10, { effects: [eff({ kind: 'cura', scaler: 'intellect', target: 'ally' })] })
const curaS = await ability(B, 'suprema', 1, { effects: [eff({ kind: 'cura', scaler: 'intellect', target: 'ally' })] })
const cura = async (ab) => { await turn(2, 1); await clear(); await db.exec('delete from battle_actions; update characters set hp_current = 100, ep_current = 600'); await as(P2); return (await val(`select combat_use_ability(gen_random_uuid(),$1,$2,$3)`, [pB, ab, pA])).effects[0].raw }
const faixa = async (ab, min, max) => { for (let i = 0; i < 25; i++) { const v = await cura(ab); assert.ok(v >= min && (v <= max || v >= min * 2), `cura ${v} fora de ${min}–${max}`) } }
// Bo: Intelecto 2 → 60 + 12 + 1d10.
await faixa(curaB1, 73, 82)
await faixa(curaB10, 60 * 2.8 + 13, 60 * 2.8 + 22)
await faixa(curaS, 313, 322)
console.log('OK: cura Comum nv.1 ~77, Comum nv.10 ~185, Suprema nv.1 ~317 (Intelecto 2)')

// 3. Debuff que soma: −1, −1 → −2; para em −3.
const quebra = await ability(A, 'comum', 1, { effects: [eff({ kind: 'debuff', attribute: 'resistance', amount: 1, duration: 2 })] })
await clear()
const resI = async () => val(`select amount from battle_effects where target_participant_id = $1 and kind = 'debuff' and attribute = 'resistance'`, [pI])
for (const esperado of [1, 2, 3, 3]) { await turn(0, 1); await use(pA, quebra, pI); assert.equal(await resI(), esperado) }
console.log('OK: debuff de −1 soma até −3')

// 4. Reações elementais: marca do primeiro elemento, golpe do segundo.
const elem = async (el, kind = 'dano', target = 'enemy') => ability(A, 'comum', 1, { effects: [eff({ kind, scaler: kind === 'cura' ? 'intellect' : 'attack', target, element: el, appliesElement: true, duration: 3 })] })
const pares = [
  ['Marine', 'Ignis', 'vaporizacao'], ['Ignis', 'Glácis', 'derretimento'], ['Marine', 'Glácis', 'congelamento'],
  ['Marine', 'Élix', 'conducao'], ['Ignis', 'Galeo', 'alastramento'], ['Élix', 'Glácis', 'superconducao'],
  ['Élix', 'Ignis', 'sobrecarga'], ['Élix', 'Galeo', 'tormenta'], ['Galeo', 'Glácis', 'nevasca'], ['Galeo', 'Marine', 'tufao'],
  ['Granite', 'Marine', 'lamacal'], ['Granite', 'Ignis', 'magma'], ['Gaia', 'Ignis', 'incendio'],
  ['Lexus', 'Ignis', 'luz_ignis'], ['Umbra', 'Lexus', 'luz_umbra'],
  ['Umbra', 'Ignis', null], ['Gaia', 'Glácis', null],
]
const habil = new Map()
const de = async (el) => { if (!habil.has(el)) habil.set(el, await elem(el)); return habil.get(el) }
const tabela = []
for (const [x, y, nome] of pares) {
  await clear(); await turn(0, 1)
  const a = await use(pA, await de(x), pI)
  assert.equal(a.effects[0].mark, x, 'marca ' + x)
  await turn(0, 1)
  const b = await use(pA, await de(y), pI)
  const r = b.effects[0].reaction?.name ?? null
  assert.equal(r, nome, `${x} + ${y}`)
  tabela.push(`${x}+${y}=${r ?? '—'}`)
}
// Germinação: cura Gaia em aliado com marca Marine (posta pela equipe).
await clear(); await turn(0, 1)
await use(pA, await elem('Marine', 'cura', 'ally'), pB); await turn(0, 1)
const g = await use(pA, await elem('Gaia', 'cura', 'ally'), pB)
assert.equal(g.effects[0].reaction?.name, 'germinacao')
// Marca posta pelo inimigo não reage para a equipe da Aya.
await clear(); await as(M)
await q1(`insert into battle_effects(battle_session_id,target_participant_id,source_participant_id,kind,attribute,amount,remaining_turns,element) values ($1,$2,$3,'marca','',1,3,'Marine')`, [S, pI, pI2])
await turn(0, 1)
assert.equal((await use(pA, await de('Ignis'), pI)).effects[0].reaction ?? null, null)
console.log('OK: reações elementais', tabela.join(' · '), '· germinacao')

// 5. Objetivos: o jogador só recebe o revelado; particular só para quem é responsável.
await as(M)
const o1 = await val(`insert into objetivos(titulo,tipo,revelado,para_todos) values ('Principal','principal',true,true) returning id`)
const o2 = await val(`insert into objetivos(titulo,tipo,revelado) values ('Escondido','secundario',false) returning id`)
const o3 = await val(`insert into objetivos(titulo,tipo,revelado) values ('Da Aya','particular',true) returning id`)
await q1('insert into objetivo_responsaveis values ($1,$2)', [o3, A])
const web = async (uid, q) => { await as(uid); await db.exec('set role authenticated'); try { return await val(q) } finally { await db.exec('reset role') } }
const titulos = async (uid) => (await web(uid, 'select objetivos_lista()')).map((o) => o.titulo).sort()
assert.deepEqual(await titulos(M), ['Da Aya', 'Escondido', 'Principal'])
assert.deepEqual(await titulos(P), ['Da Aya', 'Principal'])
assert.deepEqual(await titulos(P2), ['Principal'])
assert.equal((await web(P, 'select objetivos_lista()')).find((o) => o.titulo === 'Da Aya').responsaveis[0].name, 'Aya')
assert.deepEqual((await web(P2, 'select objetivos_elenco()')).map((c) => c.name), ['Aya', 'Bo'])
await assert.rejects(web(P, 'select count(*) from objetivos'), /permission denied|row-level/).catch(async () => assert.equal(await web(P, 'select count(*)::int from objetivos'), 0))
await assert.rejects(web(P, `insert into objetivos(titulo) values ('x')`), /row-level|permission/)
assert.equal(await val(`select visivel from menus_visiveis where chave = 'objetivos'`), false)
console.log('OK: objetivos escondidos e particulares não chegam a quem não deve')
void o1; void o2

await db.exec('reset test.uid'); await db.exec(sql(PATCH))
assert.equal(await val('select count(*)::int from objetivos'), 3)
await db.exec(`create schema if not exists storage; create table if not exists storage.buckets (id text, public boolean)`)
const res = await db.exec(sql('99_verificar-instalacao.sql'))
assert.deepEqual(res[0].rows.filter((r) => r.status !== 'OK' && Number(r['#']) <= 47 && !/storage|bucket|música|musica/i.test(r.item)).map((r) => r.item), [])
assert.equal(res[0].rows.find((r) => r['#'] === '47')?.status, 'OK')
console.log('OK: patch reaplicável e conferência 99')
process.exit(0)
