// Fluxo completo em tamanho de iPhone, no modo local, com o build de produção.
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const server = await preview({ preview: { port: 4319, strictPort: true } })
const url = 'http://localhost:4319/'
const browser = await chromium.launch({ channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR', acceptDownloads: true })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))

const shot = async (name) => { await page.waitForTimeout(350); await page.screenshot({ path: `tests/shots/${name}.png` }) }
const tab = (name) => page.locator('nav').getByRole('link', { name }).click()
const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
const sheet = () => page.getByRole('dialog')
const row = (name) => page.getByTestId('row').filter({ hasText: name })
const noOverflow = async (where) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `rolagem lateral em ${where}`)

try {
  await page.goto(url)
  await tab('Equipe')
  for (const [full, nick] of [['João da Silva', 'João'], ['Maria Souza', 'Maria'], ['Pedro Santos', 'Pedro']]) {
    await page.getByRole('button', { name: 'Cadastrar funcionário' }).click()
    await sheet().getByLabel('Nome completo').fill(full)
    await sheet().getByLabel('Apelido').fill(nick)
    await sheet().getByLabel('Setor').fill(nick === 'Maria' ? 'Sede' : 'Curral')
    // Folga fixa diferente de hoje, para o "previsto" não depender do dia do teste.
    const today = new Date().getDay()
    const names = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
    for (const d of ['Sáb', 'Dom']) await button(d, sheet()).click()
    for (const d of [(today + 2) % 7, (today + 3) % 7]) await button(names[d], sheet()).click()
    await button('Salvar', sheet()).click()
    await sheet().waitFor({ state: 'detached' })
  }
  await shot('equipe')

  // Lote com exceção antes de confirmar.
  await tab('Lançamentos')
  await page.getByRole('button', { name: 'Marcar previstos presentes' }).click()
  await button('Faltou', row('Pedro')).click()
  await page.getByRole('button', { name: 'Confirmar 3' }).click()
  await page.getByText('3 de 3 lançados').waitFor()
  await noOverflow('lançamentos')
  await shot('lancamentos')

  // Individual e correção de data anterior.
  await button('Folgou', row('Maria')).click()
  await row('Maria').locator('span', { hasText: 'Folgou' }).first().waitFor()
  await page.getByRole('button', { name: 'Anterior' }).click()
  await page.getByText('0 de 3 lançados').waitFor()
  await page.getByRole('button', { name: 'Mais opções para João da Silva' }).click()
  await button('Ausência justificada', sheet()).click()
  await sheet().getByLabel('Observação').fill('Atestado')
  await button('Salvar', sheet()).click()
  await page.getByText('1 de 3 lançados').waitFor()

  // Selecionar vários.
  await page.getByRole('button', { name: 'Selecionar vários' }).click()
  await page.getByLabel('Selecionar Maria Souza').check()
  await page.getByLabel('Selecionar Pedro Santos').check()
  await shot('lote')
  await button('Trabalhou').click()
  await page.getByText('3 de 3 lançados').waitFor()

  // Troca de folga.
  await page.getByRole('button', { name: 'Mais opções para Pedro Santos' }).click()
  await button('Troca de folga', sheet()).click()
  const future = new Date(Date.now() + 5 * 864e5).toLocaleDateString('en-CA')
  await sheet().locator('input[type=date]').fill(future)
  await shot('troca')
  await button('Salvar', sheet()).click()
  await sheet().waitFor({ state: 'detached' })
  await row('Pedro').getByText('Troca de folga').waitFor()

  await tab('Início')
  await page.getByText('Lançamento rápido').waitFor()
  await page.getByText('Tudo lançado').waitFor()
  await noOverflow('início')
  await shot('inicio')
  await button('Semana').click()
  await button('Mês').click()

  await tab('Calendário')
  await noOverflow('calendário')
  await shot('calendario-semana')
  await button('Mês').click()
  await shot('calendario-mes')

  await tab('Equipe')
  await page.getByRole('link', { name: /João da Silva/ }).click()
  await page.getByText('Ausências justificadas').waitFor()
  await noOverflow('histórico')
  await shot('historico')

  await tab('Relatórios')
  for (const [label, ext] of [['PDF', 'pdf'], ['Excel', 'xlsx'], ['CSV', 'csv']]) {
    await button(label).click()
    await page.getByText(new RegExp(`Arquivo pronto: .*\\.${ext}`)).waitFor()
    const [download] = await Promise.all([page.waitForEvent('download'), button('Baixar').click()])
    const path = `tests/shots/relatorio.${ext}`
    await download.saveAs(path)
    assert.ok(statSync(path).size > 300, `${ext} vazio`)
  }
  await noOverflow('relatórios')
  await shot('relatorios')

  // PWA: manifest, service worker e uso sem internet.
  const manifest = await (await page.request.get(url + 'manifest.webmanifest')).json()
  assert.equal(manifest.display, 'standalone')
  assert.deepEqual(manifest.icons.map((i) => i.sizes), ['192x192', '512x512', '512x512'])
  assert.ok(await page.locator('link[rel="apple-touch-startup-image"]').count() >= 8)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await context.setOffline(true)
  await page.reload()
  await tab('Lançamentos')
  await page.getByText('3 de 3 lançados').waitFor()
  await button('Faltou', row('João')).click()
  await row('João').locator('span', { hasText: 'Faltou' }).first().waitFor()
  await page.reload()
  await row('João').locator('span', { hasText: 'Faltou' }).first().waitFor()
  await button('PDF').count()
  await tab('Relatórios') // bibliotecas de exportação também funcionam offline
  await button('Excel').click()
  await page.getByText(/Arquivo pronto/).waitFor()

  await page.getByRole('link', { name: 'Ajustes' }).click()
  await page.getByText('Histórico de alterações').waitFor()
  await shot('ajustes')

  // Desativar preserva o histórico.
  await context.setOffline(false)
  await tab('Equipe')
  await page.getByRole('link', { name: /Maria Souza/ }).click()
  await button('Editar').click()
  await sheet().getByRole('checkbox').uncheck()
  await button('Salvar', sheet()).click()
  await sheet().waitFor({ state: 'detached' })
  await page.getByText('Inativo', { exact: true }).waitFor()
  assert.ok(await page.getByText('Trabalhou', { exact: true }).count() > 0, 'histórico sumiu')

  assert.deepEqual(errors, [], 'erros no console')
  console.log('E2E OK')
} catch (e) {
  await page.screenshot({ path: 'tests/shots/falha.png' })
  console.log('console:', errors)
  throw e
} finally {
  await browser.close()
  await server.close()
}
