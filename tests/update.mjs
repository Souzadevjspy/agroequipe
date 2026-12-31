// Versão nova é aplicada sozinha, mas não no meio de um formulário. Rode depois do build.
import assert from 'node:assert/strict'
import { appendFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const server = await preview({ preview: { port: 4321, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.goto('http://localhost:4321/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  const mark = () => page.evaluate(() => { window.__old = true })
  const reloaded = () => page.waitForFunction(() => !window.__old, null, { timeout: 15000 })
  const publish = () => appendFileSync('dist/sw.js', `\n// ${Date.now()}`)
  const check = () => page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update())

  await mark(); publish(); await check(); await reloaded()

  await page.locator('nav').getByRole('link', { name: 'Equipe' }).click()
  await page.getByRole('button', { name: 'Cadastrar funcionário' }).click()
  await page.getByLabel('Nome completo').fill('Meio digitado')
  await mark(); publish(); await check()
  await page.waitForTimeout(4000)
  assert.equal(await page.getByLabel('Nome completo').inputValue(), 'Meio digitado')
  await page.getByRole('button', { name: 'Fechar' }).click()
  await reloaded()
  console.log('ATUALIZAÇÃO OK')
} finally {
  await browser.close()
  await server.close()
}
