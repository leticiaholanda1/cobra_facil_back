import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { setTimeout } from 'node:timers/promises'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://localhost:5174'
const realApi = process.env.COBRA_TEST_API
const server = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--port', '5174'],
  {
    env: {
      ...process.env,
      VITE_API_BASE_URL: realApi || 'http://localhost:8000',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  },
)
let output = ''
server.stdout.on('data', (data) => {
  output += data
})
server.stderr.on('data', (data) => {
  output += data
})
let browser
let page
try {
  for (let attempt = 0; ; attempt++) {
    if (server.exitCode !== null) throw new Error(output)
    try {
      if ((await fetch(origin)).ok) break
    } catch {
      /* waiting for Vite */
    }
    if (attempt > 100) throw new Error(`Vite unavailable: ${output}`)
    await setTimeout(100)
  }
  browser = await chromium.launch({ headless: true })
  const context = await browser.newContext()
  page = await context.newPage()
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  let authenticated = false
  let meCalls = 0
  let csrfCalls = 0
  let mode = 'normal'
  if (!realApi) {
    await page.route('http://localhost:8000/api/**', async (route) => {
      const url = new URL(route.request().url())
      const resource = url.pathname.split('/').filter(Boolean).at(-1)
      const reply = (status, body) => route.fulfill({ status, json: body })
      if (mode === 'offline') return route.abort('failed')
      if (resource === 'csrf') {
        csrfCalls++
        return reply(200, { csrfToken: 'test-csrf' })
      }
      if (resource === 'me') {
        meCalls++
        return reply(
          authenticated ? 200 : 401,
          authenticated
            ? { user: { id: 1, username: 'operador-browser' } }
            : { detail: 'Autenticação necessária.' },
        )
      }
      if (resource === 'login') {
        assert.equal(route.request().headers()['x-csrftoken'], 'test-csrf')
        const data = route.request().postDataJSON()
        authenticated =
          data.username === 'operador-browser' &&
          data.password === 'senha-browser'
        return reply(
          authenticated ? 200 : 401,
          authenticated
            ? { user: { id: 1, username: data.username } }
            : { detail: 'Usuário ou senha inválidos.' },
        )
      }
      if (resource === 'logout') {
        assert.equal(route.request().headers()['x-csrftoken'], 'test-csrf')
        if (mode === 'logout-fail')
          return reply(500, { detail: 'Falha temporária.' })
        authenticated = false
        return reply(200, { detail: 'Sessão encerrada.' })
      }
      return reply(403, { detail: 'Permissão negada.' })
    })
  }
  await page.goto(origin)
  await page.waitForURL(`${origin}/login`)
  await page
    .getByRole('heading', { name: 'Cobra Fácil', exact: true })
    .waitFor()
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page.getByText('Informe seu usuário.', { exact: true }).waitFor()
  await page.getByText('Informe sua senha.', { exact: true }).waitFor()
  if (!realApi) assert.equal(meCalls, 1, 'StrictMode must not duplicate /me')
  const username = process.env.COBRA_TEST_USER || 'operador-browser'
  const password = process.env.COBRA_TEST_PASSWORD || 'senha-browser'
  await page.getByLabel('Usuário', { exact: true }).fill(username)
  await page.getByLabel('Senha', { exact: true }).fill('errada')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page
    .getByRole('alert')
    .filter({ hasText: 'Usuário ou senha inválidos.' })
    .waitFor()
  if (!realApi) {
    mode = 'offline'
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await page
      .getByRole('alert')
      .filter({ hasText: 'Não foi possível conectar à API.' })
      .waitFor()
    mode = 'normal'
  }
  for (const [width, height] of [
    [320, 740],
    [360, 800],
    [768, 1024],
    [1366, 768],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    )
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `Horizontal scroll at ${width}`,
    )
    await page
      .getByRole('button', { name: 'Entrar', exact: true })
      .scrollIntoViewIfNeeded()
    assert.ok(
      await page
        .getByRole('button', { name: 'Entrar', exact: true })
        .isVisible(),
    )
  }
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page.waitForURL(`${origin}/`)
  await page.getByText(`Olá, ${username}.`, { exact: true }).waitFor()
  await page.reload()
  await page.getByText(`Olá, ${username}.`, { exact: true }).waitFor()
  await page.goto(`${origin}/login`)
  await page.waitForURL(`${origin}/`)
  if (!realApi) {
    mode = 'logout-fail'
    await page.getByRole('button', { name: 'Sair', exact: true }).click()
    await page
      .getByRole('alert')
      .filter({ hasText: 'Falha temporária.' })
      .waitFor()
    assert.equal(page.url(), `${origin}/`)
    mode = 'normal'
  }
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await page.waitForURL(`${origin}/login`)
  assert.equal(await page.evaluate(() => localStorage.length), 0)
  if (!realApi) {
    authenticated = true
    await page.reload()
    await page.waitForURL(`${origin}/`)
    authenticated = false
    // Exercise expiry detection in the existing Axios client without adding UI.
    await page.evaluate(async () => {
      const { api } = await import('/src/services/api.ts')
      try {
        await api.get('/api/clientes/')
      } catch {
        /* expected 403 */
      }
    })
    await page.waitForURL(`${origin}/login`)
    mode = 'offline'
    await page.reload()
    await page
      .getByText('Não foi possível verificar a sessão', { exact: true })
      .waitFor()
    mode = 'normal'
    await page
      .getByRole('button', { name: 'Tentar novamente', exact: true })
      .click()
    await page
      .getByRole('heading', { name: 'Boas-vindas', exact: true })
      .waitFor()
    assert.ok(csrfCalls >= 4)
  }
  assert.deepEqual(errors, [])
  console.log(
    realApi
      ? 'PASS: browser + real Django session, CSRF, login, reload and logout'
      : 'PASS: login, validation, errors, network, redirects, session, logout, expiry, retry, responsive layouts (5), no horizontal scroll',
  )
} catch (error) {
  console.error(
    'Browser failure:',
    page?.url(),
    await page?.locator('body').innerText(),
    await page?.evaluate(() =>
      [...document.querySelectorAll('*')]
        .map((el) => ({
          tag: el.tagName,
          cls: el.className,
          right: el.getBoundingClientRect().right,
          width: el.getBoundingClientRect().width,
        }))
        .filter((el) => el.right > innerWidth),
    ),
  )
  console.error(
    await page
      ?.locator('button')
      .evaluateAll((elements) => elements.map((el) => el.outerHTML)),
  )
  throw error
} finally {
  await browser?.close()
  server.kill('SIGTERM')
}
