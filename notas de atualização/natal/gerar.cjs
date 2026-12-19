// Gera o mapa da mansão (3200x1800). Uso, na raiz do projeto:
//   PLAYWRIGHT_MODULE=<pasta>/node_modules/playwright node "notas de atualização/natal/gerar.cjs" <saida.webp|.png> [limpo]
// "limpo" tira nomes, números e tokens: é a versão que vai de fundo no jogo.
const fs = require('fs'), path = require('path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const out = process.argv[2], labels = process.argv[3] !== 'limpo'
;(async () => {
  const b = await chromium.launch()
  const p = await b.newPage()
  let failed = null
  p.on('pageerror', (e) => { failed = e.stack })
  await p.setContent('<body></body>')
  await p.evaluate((l) => { window.LABELS = l }, labels)
  await p.addScriptTag({ content: ['cena1.js', 'cena2.js'].map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n') })
  if (failed || !(await p.evaluate(() => window.DONE))) { console.error(failed || 'cena incompleta'); process.exit(1) }
  const d = await p.evaluate((t) => document.querySelector('canvas').toDataURL(t, 0.86), out.endsWith('.png') ? 'image/png' : 'image/webp')
  fs.writeFileSync(out, Buffer.from(d.split(',')[1], 'base64'))
  await b.close()
})()
