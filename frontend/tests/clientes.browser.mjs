import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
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
  for (let i = 0; ; i++) {
    if (server.exitCode !== null) throw new Error(output)
    try {
      if ((await fetch(origin)).ok) break
    } catch {
      /* Vite starting */
    }
    if (i > 100) throw new Error(output)
    await setTimeout(100)
  }
  browser = await chromium.launch({ headless: true })
  const context = await browser.newContext()
  page = await context.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  let authenticated = false
  let mode = 'normal'
  let writes = 0
  const blank = {
    cpf: null,
    whatsapp: '',
    email: '',
    cep: '',
    logradouro: '',
    numero: '',
    complemento: '',
    bairro: '',
    cidade: '',
    estado: '',
    observacoes: '',
    ativo: true,
    criado_em: '2026-11-08T12:00:00Z',
    atualizado_em: '2026-11-08T12:00:00Z',
  }
  const clients = Array.from({ length: 26 }, (_, i) => ({
    ...blank,
    id: i + 1,
    nome: `Cliente ${String(i + 1).padStart(2, '0')}`,
    telefone: '85999990000',
    cpf: i === 0 ? '52998224725' : null,
  }))
  const paginated = (results, url) => ({
    count: results.length,
    next:
      results.length > 25 && url.searchParams.get('page') !== '2'
        ? 'http://localhost:8000/api/?page=2'
        : null,
    previous: null,
    results: results.slice(
      ((Number(url.searchParams.get('page')) || 1) - 1) * 25,
      (Number(url.searchParams.get('page')) || 1) * 25,
    ),
  })
  if (!realApi) {
    await context.addCookies([
      { name: 'csrftoken', value: 'test-csrf', url: 'http://localhost:8000' },
    ])
    await page.route('http://localhost:8000/api/**', async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const path = url.pathname
      const reply = (status, json) => route.fulfill({ status, json })
      if (path === '/api/auth/me/')
        return reply(
          authenticated ? 200 : 401,
          authenticated
            ? { user: { id: 1, username: 'operador-browser' } }
            : { detail: 'Autenticação necessária.' },
        )
      if (path === '/api/auth/csrf/')
        return reply(200, { csrfToken: 'test-csrf' })
      if (path === '/api/auth/login/') {
        authenticated = true
        return reply(200, { user: { id: 1, username: 'operador-browser' } })
      }
      if (path === '/api/auth/logout/') {
        authenticated = false
        return reply(200, {})
      }
      if (mode === 'offline') return route.abort('failed')
      if (mode === 'forbidden')
        return reply(403, { detail: 'Permissão negada.' })
      if (/\/resumo-financeiro\/$/.test(path)) {
        if (mode === 'summary-fail') return reply(500, {})
        return reply(200, {
          total_compras: '1000.00',
          total_entradas_recebidas: '100.00',
          total_pago_parcelas: '100.00',
          total_efetivamente_pago: '200.00',
          saldo_devedor: '800.00',
          saldo_entrada_estornada: '0.00',
          parcelas_pendentes: 3,
          parcelas_vencidas: 0,
          parcelas_quitadas: 0,
        })
      }
      if (path === '/api/vendas/') {
        assert.ok(Number(url.searchParams.get('cliente')) > 0)
        if (url.searchParams.get('cliente') !== '1')
          return reply(200, paginated([], url))
        return reply(
          200,
          paginated(
            [
              {
                id: 1,
                cliente: 1,
                data_venda: '2026-11-08',
                valor_total: '1000.00',
                valor_entrada: '100.00',
                valor_financiado: '900.00',
                quantidade_parcelas: 3,
                status: 'ativa',
              },
              {
                id: 2,
                cliente: 1,
                data_venda: '2026-11-08',
                valor_total: '70.00',
                valor_entrada: '0.00',
                valor_financiado: '70.00',
                quantidade_parcelas: 1,
                status: 'cancelada',
              },
            ],
            url,
          ),
        )
      }
      if (path === '/api/parcelas/') {
        assert.ok(Number(url.searchParams.get('cliente')) > 0)
        if (url.searchParams.get('cliente') !== '1')
          return reply(200, paginated([], url))
        return reply(
          200,
          paginated(
            [
              {
                id: 1,
                venda: 1,
                cliente: 1,
                venda_status: 'ativa',
                numero: 1,
                vencimento: '2030-12-10',
                valor_original: '300.00',
                valor_pago: '100.00',
                saldo_restante: '200.00',
                status: 'parcial',
              },
            ],
            url,
          ),
        )
      }
      const id = Number(path.split('/')[3])
      if (request.method() !== 'GET') {
        writes++
        assert.equal(request.headers()['x-csrftoken'], 'test-csrf')
        const data = request.postDataJSON()
        if (data.cpf === '11111111111')
          return reply(400, { cpf: ['Informe um CPF válido.'] })
        if (data.cpf === '52998224725' && id !== 1)
          return reply(400, { cpf: ['Já existe um cliente com este CPF.'] })
        const saved = { ...blank, ...data, id: id || 27 }
        if (id)
          clients.splice(
            clients.findIndex((c) => c.id === id),
            1,
            saved,
          )
        else clients.push(saved)
        return reply(id ? 200 : 201, saved)
      }
      if (id) {
        const found = clients.find((c) => c.id === id)
        return reply(found ? 200 : 404, found || {})
      }
      if (mode === 'slow') await setTimeout(500)
      const search = (url.searchParams.get('search') || '').toLowerCase()
      return reply(
        200,
        paginated(
          clients
            .filter((c) =>
              [c.nome, c.cpf || '', c.telefone].some((value) =>
                value.toLowerCase().includes(search),
              ),
            )
            .sort((a, b) => a.nome.localeCompare(b.nome)),
          url,
        ),
      )
    })
  }
  await page.goto(`${origin}/clientes`)
  await page.waitForURL(`${origin}/login`)
  await page
    .getByLabel('Usuário', { exact: true })
    .fill(process.env.COBRA_TEST_USER || 'operador-browser')
  await page
    .getByLabel('Senha', { exact: true })
    .fill(process.env.COBRA_TEST_PASSWORD || 'senha-browser')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page.waitForURL(`${origin}/`)
  await page.getByRole('button', { name: 'Acessar clientes' }).click()
  await page.getByText('26 cliente(s)', { exact: true }).waitFor()
  await page.locator('.ant-pagination-item-2').click()
  await page.waitForURL(/page=2/)
  await page
    .getByRole('link', { name: 'Cliente 26', exact: true })
    .filter({ visible: true })
    .waitFor()
  async function search(value) {
    await page.getByLabel('Pesquisar clientes', { exact: true }).fill(value)
    await page.getByRole('button', { name: 'Pesquisar', exact: true }).click()
  }
  await search('52998224725')
  await page.getByText('1 cliente(s)', { exact: true }).waitFor()
  assert.ok(
    !(await page.locator('.app-content').innerText()).includes(
      '529.982.247-25',
    ),
  )
  await search('85999990000')
  await page.getByText('26 cliente(s)', { exact: true }).waitFor()
  await search('inexistente')
  await page
    .getByText('Nenhum cliente encontrado', { exact: true })
    .filter({ visible: true })
    .waitFor()
  await page.getByRole('button', { name: 'Novo cliente' }).click()
  const dialog = page.getByRole('dialog')
  await dialog
    .getByLabel('Nome', { exact: true })
    .fill('Novo cliente navegador')
  await dialog.getByLabel('Telefone', { exact: true }).fill('(85) 98888-7777')
  await dialog.getByLabel('CPF (opcional)', { exact: true }).fill('11111111111')
  await dialog.getByRole('button', { name: 'Salvar cliente' }).click()
  await dialog.getByText('Informe um CPF válido.', { exact: true }).waitFor()
  assert.equal(
    await dialog.getByLabel('Nome', { exact: true }).inputValue(),
    'Novo cliente navegador',
  )
  await dialog.getByLabel('CPF (opcional)', { exact: true }).fill('52998224725')
  await dialog.getByRole('button', { name: 'Salvar cliente' }).click()
  await dialog
    .getByText('Já existe um cliente com este CPF.', { exact: true })
    .waitFor()
  await dialog.getByLabel('CPF (opcional)', { exact: true }).fill('')
  await dialog.getByRole('button', { name: 'Salvar cliente' }).click()
  await dialog.waitFor({ state: 'hidden' })
  await search('Novo cliente navegador')
  await page.getByText('1 cliente(s)', { exact: true }).waitFor()
  await page
    .getByRole('button', { name: 'Editar Novo cliente navegador', exact: true })
    .filter({ visible: true })
    .click()
  await dialog
    .getByLabel('Nome', { exact: true })
    .fill('Novo cliente atualizado')
  await dialog.getByRole('button', { name: 'Salvar cliente' }).click()
  await dialog.waitFor({ state: 'hidden' })
  await search('Novo cliente atualizado')
  await page
    .getByRole('button', {
      name: 'Visualizar Novo cliente atualizado',
      exact: true,
    })
    .filter({ visible: true })
    .click()
  await page
    .getByRole('heading', { name: 'Novo cliente atualizado', exact: true })
    .waitFor()
  await page.reload()
  await page
    .getByRole('heading', { name: 'Novo cliente atualizado', exact: true })
    .waitFor()
  // Cadastro editado é persistente; resumo/histórico são testados no cliente com vendas.
  await page.goto(`${origin}/clientes/1`)
  await page.getByRole('heading', { name: 'Cliente 01', exact: true }).waitFor()
  await page.getByText('R$ 800,00', { exact: true }).waitFor()
  await page.getByText('Cancelada', { exact: true }).waitFor()
  await page.getByRole('tab', { name: 'Parcelas', exact: true }).click()
  await page.getByText('Parcial', { exact: true }).first().waitFor()
  await page
    .getByRole('button', { name: 'Editar cliente', exact: true })
    .click()
  await dialog
    .getByLabel('Observações', { exact: true })
    .fill('Cadastro conferido no navegador.')
  await dialog.getByRole('button', { name: 'Salvar cliente' }).click()
  await dialog.waitFor({ state: 'hidden' })
  await page
    .getByText('Cadastro conferido no navegador.', { exact: true })
    .waitFor()
  await mkdir('tests/artifacts', { recursive: true })
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1000 })
    await setTimeout(150)
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `Detail overflow at ${width}`,
    )
    if ([390, 1440].includes(width))
      await page.screenshot({
        path: `tests/artifacts/cliente-${width}.png`,
        fullPage: true,
      })
    await page
      .getByRole('button', { name: 'Editar cliente', exact: true })
      .click()
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `Form overflow at ${width}`,
    )
    await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click()
    await page.getByRole('link', { name: 'Voltar para clientes' }).click()
    await page.getByText('27 cliente(s)', { exact: true }).waitFor()
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `List overflow at ${width}`,
    )
    if ([390, 1440].includes(width))
      await page.screenshot({
        path: `tests/artifacts/clientes-${width}.png`,
        fullPage: true,
      })
    if (width < 992) {
      await page.getByRole('button', { name: 'Abrir menu' }).click()
      await page
        .getByRole('menuitem', { name: 'Clientes', exact: true })
        .filter({ visible: true })
        .click()
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
    }
    await page.goto(`${origin}/clientes/1`)
    await page
      .getByRole('heading', { name: 'Cliente 01', exact: true })
      .waitFor()
  }
  if (!realApi) {
    assert.equal(writes, 5)
    mode = 'summary-fail'
    await page.reload()
    await page.getByRole('alert').waitFor()
    await page
      .getByRole('heading', { name: 'Cliente 01', exact: true })
      .waitFor()
    mode = 'normal'
    await page
      .getByRole('button', { name: 'Tentar novamente', exact: true })
      .click()
    await page.getByText('R$ 800,00', { exact: true }).waitFor()
    mode = 'offline'
    await page.goto(`${origin}/clientes`)
    await page
      .getByRole('alert')
      .filter({ hasText: 'Não foi possível conectar' })
      .waitFor()
    mode = 'slow'
    await page
      .getByRole('button', { name: 'Tentar novamente', exact: true })
      .click()
    await page.getByRole('status').filter({ hasText: 'Carregando' }).waitFor()
    await page.getByText('27 cliente(s)', { exact: true }).waitFor()
    mode = 'forbidden'
    await page.reload()
    await page.getByRole('alert').filter({ hasText: 'Acesso negado' }).waitFor()
    assert.ok(page.url().includes('/clientes'))
    mode = 'normal'
    await page
      .getByRole('button', { name: 'Tentar novamente', exact: true })
      .click()
    await page.getByText('27 cliente(s)', { exact: true }).waitFor()
  }
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await page.waitForURL(`${origin}/login`)
  assert.equal(await page.evaluate(() => localStorage.length), 0)
  assert.deepEqual(errors, [])
  console.log(
    `PASS: clientes ${realApi ? '+ Django/PostgreSQL/CSRF reais' : 'com respostas controladas'}, pesquisa, paginação, cadastro, CPF inválido/duplicado, edição, detalhe, resumo, histórico, logout, 5 larguras sem overflow`,
  )
} catch (error) {
  console.error(
    'Failure at:',
    page?.url(),
    await page?.locator('body').innerText(),
  )
  throw error
} finally {
  await browser?.close()
  server.kill('SIGTERM')
}
