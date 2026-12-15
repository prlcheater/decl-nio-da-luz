// Teste de fumaça no navegador (Playwright) com o Supabase simulado: nada sai da máquina.
// Cobre as páginas públicas, a ficha e o VTT (ataque básico, números flutuantes, turno).
//
// Uso (com `npm run dev` rodando em outra janela):
//   npm i --prefix <pasta-temporária> playwright@1
//   <pasta-temporária>/node_modules/.bin/playwright install chromium
//   PLAYWRIGHT_MODULE=<pasta-temporária>/node_modules/playwright node tests/app-smoke.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')

const env = fs.readFileSync('.env', 'utf8')
const api = new URL(env.match(/^VITE_SUPABASE_URL\s*=\s*["']?([^"'\r\n]+)/m)[1].trim())
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5173'
const storageKey = 'sb-' + api.hostname.split('.')[0] + '-auth-token'
const userId = '11111111-1111-4111-8111-111111111111'
const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'veigas@example.com' }

function freshState(role) {
  return {
    role,
    calls: [],
    battle: { id: 'battle-1', name: null, status: 'active', round_number: 1, current_turn_index: 0, created_at: new Date().toISOString() },
    map: { id: 'map-1', battle_session_id: 'battle-1', name: null, image_url: null, grid_cols: 16, grid_rows: 9 },
    tokens: [
      { id: 't-a', battle_session_id: 'battle-1', map_id: 'map-1', participant_id: 'p-a', label: 'Veigas', x: 0.3, y: 0.5, color: null, size: 1, z: 0 },
      { id: 't-e', battle_session_id: 'battle-1', map_id: 'map-1', participant_id: 'p-e', label: 'Sentinela', x: 0.7, y: 0.5, color: null, size: 1, z: 1 },
    ],
    participants: [
      { id: 'p-a', battle_session_id: 'battle-1', character_id: 'char-1', enemy_instance_id: null, name: 'Veigas', side: 'aliado', initiative_total: 20 },
      { id: 'p-e', battle_session_id: 'battle-1', character_id: null, enemy_instance_id: 'inst-1', name: 'Sentinela', side: 'inimigo', initiative_total: 10 },
    ],
    char: { id: 'char-1', user_id: userId, name: 'Veigas', title: 'Vigia', level: 10, xp_progress: 0, portrait_url: null, credits: 0, cifras: 0, hp_current: 1000, ep_current: 500, attack: 4, resistance: 3, agility: 2, intellect: 3, charisma: 2, lore: '', status: 'active', classes: { name: 'Sentinela' }, elements: { name: 'Élix' } },
    inst: { id: 'inst-1', enemy_id: 'enemy-1', status: 'active', hp_current: 1500, ep_current: 300, enemies: { name: 'Sentinela', portrait_url: null, tier: 'comum', level: 10, attack: 3, resistance: 1, agility: 1, intellect: 2, charisma: 1 } },
    actions: [
      { actor_participant_id: 'p-a', kind: 'ability', round_number: 1, result: { effects: [{ kind: 'dano', target: 'p-e', target_name: 'Sentinela', hp_loss: 42 }] } },
      { actor_participant_id: 'p-e', kind: 'ability', round_number: 1, result: { effects: [{ kind: 'dano', target: 'p-a', target_name: 'Veigas', hp_loss: 20 }] } },
      { actor_participant_id: 'p-a', kind: 'turn', round_number: 1, result: { ticks: [] } },
    ],
    ability: { ability_id: 'ab-1', level: 1, abilities: { name: 'Pulso', description: null, type: 'comum', tipo_efeito: 'dano', definition: null, combat_enabled: true } },
  }
}

async function newContext(browser, state) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  if (state) {
    await context.addInitScript(({ key, user }) => {
      const exp = Math.floor(Date.now() / 1000) + 3600
      const token = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' })) + '.' + btoa(JSON.stringify({ sub: user.id, exp, role: 'authenticated' })) + '.test'
      localStorage.setItem(key, JSON.stringify({ access_token: token, refresh_token: 'test', expires_at: exp, expires_in: 3600, token_type: 'bearer', user }))
    }, { key: storageKey, user })
  }
  // Sem Realtime: o teste garante que a tela funciona só com as respostas das RPCs.
  await context.routeWebSocket('**/realtime/**', (socket) => socket.close())
  await context.route(api.origin + '/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const name = url.pathname.split('/').pop()
    const method = req.method()
    const body = method === 'GET' || method === 'DELETE' ? null : req.postDataJSON()
    let result = []
    let status = 200
    if (!state) result = []
    else if (url.pathname.includes('/auth/')) result = user
    else if (name === 'profiles') result = [{ id: userId, username: 'Veigas', avatar_url: null, role: state.role }]
    else if (name === 'battle_sessions') {
      if (method === 'PATCH') { Object.assign(state.battle, body); result = [] }
      else result = state.battle.status === 'active' ? [state.battle] : []
    }
    else if (name === 'battle_actions') result = state.actions
    else if (name === 'battle_maps') result = [state.map]
    else if (name === 'battle_tokens') result = state.tokens
    else if (name === 'battle_participants') result = state.participants
    else if (name === 'characters') result = [state.char]
    else if (name === 'enemy_instances') result = [state.inst]
    else if (name === 'character_abilities' || name === 'enemy_abilities') result = [state.ability]
    else if (name === 'combat_basic_attack' || name === 'combat_use_ability' || name === 'combat_next_turn') {
      state.calls.push({ name, body })
      if (name === 'combat_next_turn') {
        state.battle.current_turn_index = 1
        result = { index: 1, expired: [], ticks: [{ target: 'p-e', target_name: 'Sentinela', hp_loss: 15, hp_max: 2000 }] }
      } else if (name === 'combat_basic_attack' && state.calls.filter((c) => c.name === 'combat_basic_attack').length > 1) {
        status = 400
        result = { message: 'Ataque básico já usado neste turno.' }
      } else {
        state.inst.hp_current -= 42
        result = { action_id: body.p_action_id, basico: name === 'combat_basic_attack', effects: [{ kind: 'dano', target: 'p-e', target_name: 'Sentinela', hp_loss: 30, hp_max: 2000 }, { kind: 'dano', target: 'p-e', target_name: 'Sentinela', hp_loss: 12, hp_max: 2000 }] }
      }
    }
    if (status === 200 && req.headers().accept?.includes('vnd.pgrst.object') && Array.isArray(result)) result = result[0] ?? null
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(result) })
  })
  const page = await context.newPage()
  const errors = []
  const requests = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()) })
  page.on('request', (r) => requests.push(r.url()))
  return { context, page, errors, requests }
}

// Centro de um token no palco (mesma conta "contida" 16:9 do VTT).
async function tokenPoint(page, x, y) {
  const box = await page.locator('.konvajs-content').boundingBox()
  const ar = 16 / 9
  let w = box.width, h = box.height, ox = 0, oy = 0
  if (box.width / box.height > ar) { w = box.height * ar; ox = (box.width - w) / 2 } else { h = box.width / ar; oy = (box.height - h) / 2 }
  return { x: box.x + ox + x * w, y: box.y + oy + y * h }
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  try {
    // 1. Páginas públicas, sem login: abrem sem erro e não baixam o motion.
    {
      const { context, page, errors, requests } = await newContext(browser, null)
      await page.goto(base + '/')
      await page.getByText('Declínio').first().waitFor({ timeout: 15000 })
      await page.waitForTimeout(2500)
      // A Home não usa motion (Codex e Livro usam, pelo BlurText, e baixam sob demanda).
      assert.ok(!requests.some((u) => /motion/.test(u)), 'Home não baixa motion')
      for (const [path, text] of [['/codice', 'Códice'], ['/livro', 'Livro'], ['/login', 'Elementalista']]) {
        await page.goto(base + path)
        await page.getByText(text).first().waitFor({ timeout: 15000 })
        await page.waitForTimeout(600)
      }
      assert.deepEqual(errors, [], 'erros nas páginas públicas')
      assert.ok(!requests.some((u) => /realtime/.test(u)), 'visitante não abre Realtime')
      const anim = await page.goto(base + '/').then(() => page.locator('.gradient-animated').first().evaluate((el) => getComputedStyle(el).animationName))
      assert.match(anim, /gradient-text-pan/, 'GradientText anima por CSS')
      console.log('OK: páginas públicas sem erro, sem motion e sem Realtime; gradiente por CSS')
      await context.close()
    }

    // 2. VTT do jogador: ataque básico, número flutuante somado e trava de 1x por turno.
    {
      const state = freshState('player')
      const { context, page, errors } = await newContext(browser, state)
      await page.goto(base + '/player/vtt')
      await page.locator('.konvajs-content').waitFor({ timeout: 15000 })
      await page.getByText('Toque num alvo para agir', { exact: false }).waitFor()
      assert.equal(await page.getByRole('button', { name: 'Próximo turno' }).count(), 0, 'jogador não passa o turno (2.6)')
      const enemy = await tokenPoint(page, 0.7, 0.5)
      await page.mouse.click(enemy.x, enemy.y)
      await page.locator('.vtt-action-card').getByText('Sentinela').waitFor()
      await page.getByRole('button', { name: /Ataque básico/ }).click()
      const call = state.calls.find((c) => c.name === 'combat_basic_attack')
      assert.ok(call, 'ataque básico chama combat_basic_attack')
      assert.equal(call.body.p_actor_participant_id, 'p-a')
      assert.equal(call.body.p_target_participant_id, 'p-e')
      await page.getByText('42', { exact: true }).waitFor({ timeout: 3000 })
      await page.mouse.click(enemy.x, enemy.y)
      await page.locator('.vtt-action-card').getByText('usado', { exact: true }).waitFor()
      assert.equal(await page.getByRole('button', { name: /Ataque básico/ }).isDisabled(), true)
      assert.deepEqual(errors, [], 'erros no VTT do jogador')
      console.log('OK: VTT do jogador — básico via RPC certa, dano somado (30+12=42) e botão travado no turno')
      await context.close()
    }

    // 3. VTT do mestre: passar o turno atualiza a tela sem Realtime e mostra o tick.
    {
      const state = freshState('mestre')
      const { context, page, errors } = await newContext(browser, state)
      await page.goto(base + '/player/vtt')
      await page.getByText('Turno de Veigas').waitFor({ timeout: 15000 })
      await page.getByRole('button', { name: 'Próximo turno' }).click()
      await page.getByText('Turno de Sentinela').waitFor({ timeout: 3000 })
      await page.getByText('15', { exact: true }).waitFor({ timeout: 3000 })
      assert.equal(state.calls[0].name, 'combat_next_turn')
      assert.deepEqual(errors, [], 'erros no VTT do mestre')
      console.log('OK: VTT do mestre — turno avança na hora (sem Realtime) e o tick aparece')
      // Fila de turnos e fim do combate com resumo e MVP.
      await page.getByRole('navigation', { name: 'Ordem dos turnos' }).waitFor()
      page.once('dialog', (d) => d.accept())
      await page.getByRole('button', { name: 'Encerrar combate' }).click()
      await page.getByText('MVP do combate').waitFor({ timeout: 5000 })
      await page.getByText('Maior golpe').waitFor()
      assert.equal(state.battle.status, 'ended')
      assert.deepEqual(errors, [], 'erros no fim do combate')
      console.log('OK: fila de turnos na tela; encerrar abre o resumo com MVP')
      await context.close()
    }

    // 4. Ficha do jogador carrega sem erro.
    {
      const state = freshState('player')
      const { context, page, errors } = await newContext(browser, state)
      await page.goto(base + '/player/ficha')
      await page.locator('h1').filter({ hasText: 'Veigas' }).waitFor({ timeout: 15000 })
      await page.waitForTimeout(800)
      assert.deepEqual(errors, [], 'erros na ficha')
      console.log('OK: ficha do jogador carrega sem erro')
      await context.close()
    }

    console.log('\nTodos os testes de navegador passaram.')
  } finally {
    await browser.close()
  }
}

main().catch((e) => { console.error(e); process.exit(1) })
