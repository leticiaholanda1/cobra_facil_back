import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { setTimeout } from 'node:timers/promises'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://localhost:5174'
const realApi = process.env.COBRA_TEST_API
const api = realApi || 'http://localhost:8000'
const server = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--port', '5174', '--strictPort'],
  {
    env: { ...process.env, VITE_API_BASE_URL: api },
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

const blankClient = {
  cpf: null,
  telefone: '85999990000',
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
  criado_em: '2026-11-08T12:00:00Z',
  atualizado_em: '2026-11-08T12:00:00Z',
  ativo: true,
}
const clientes = [
  { ...blankClient, id: 1, nome: 'Ana Silva' },
  { ...blankClient, id: 2, nome: 'Bruno Lima' },
]
const vendas = Array.from({ length: 26 }, (_, index) => ({
  id: index + 1,
  cliente: index === 1 ? 2 : 1,
  data_venda: '2026-11-08',
  valor_total: index === 1 ? '120.00' : '100.00',
  valor_entrada: index === 1 ? '20.00' : '0.00',
  valor_financiado: '100.00',
  quantidade_parcelas: index === 1 ? 10 : 3,
  parcelas_futuras: index === 1 ? 10 : 3,
  total_vezes: index === 1 ? 11 : 3,
  status: index === 25 ? 'cancelada' : 'ativa',
  itens: [
    {
      id: 1,
      descricao: 'Compra para teste',
      quantidade: 1,
      valor_total: '100.00',
    },
  ],
  motivo_cancelamento: '',
  observacoes: '',
  cancelada_em: null,
}))
const paginated = (rows, url) => {
  const page = Number(url.searchParams.get('page')) || 1
  return {
    count: rows.length,
    previous: page > 1 ? '?page=1' : null,
    next: rows.length > page * 25 ? '?page=2' : null,
    results: rows.slice((page - 1) * 25, page * 25),
  }
}
const getParcelas = (venda) => {
  if (venda.parcelas)
    return venda.parcelas.map((parcela) => ({
      ...parcela,
      venda_status: venda.status,
    }))
  const valores =
    venda.id === 2
      ? Array.from({ length: 10 }, (_, i) => [
          '10.00',
          '0.00',
          '10.00',
          `2028-${String(i + 1).padStart(2, '0')}-15`,
          'pendente',
        ])
      : [
          ['33.33', '10.00', '23.33', '2028-01-31', 'parcial'],
          ['33.33', '33.33', '0.00', '2028-02-29', 'paga'],
          ['33.34', '0.00', '33.34', '2028-03-31', 'vencida'],
        ]
  return valores.map(
    (
      [valor_original, valor_pago, saldo_restante, vencimento, status],
      index,
    ) => ({
      id: index + 1,
      venda: venda.id,
      cliente: venda.cliente,
      venda_status: venda.status,
      numero: index + 1,
      valor_original,
      valor_pago: venda.id === 3 ? valor_pago : '0.00',
      saldo_restante: venda.id === 3 ? saldo_restante : valor_original,
      vencimento,
      status: venda.id === 3 ? status : 'pendente',
    }),
  )
}

let authenticated = false
let listMode = 'normal'
let createMode = 'invalid'
let cancelMode = 'offline'
const writes = []
const simulations = []
let ultimoPlano
const cancellations = []
const filters = []
let browser
try {
  for (let i = 0; ; i++) {
    if (server.exitCode !== null) throw new Error(output)
    try {
      if ((await fetch(origin)).ok) break
    } catch {
      // Aguarda a inicialização do Vite.
    }
    if (i > 100) throw new Error(output)
    await setTimeout(100)
  }
  browser = await chromium.launch()
  const page = await browser.newPage({ locale: 'pt-BR' })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(9000)

  if (!realApi) {
    await page.route(`${api}/api/**`, async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const path = url.pathname
      const params = url.searchParams
      const reply = (status, json) => route.fulfill({ status, json })
      const user = { id: 1, username: 'operador-vendas' }
      if (path === '/api/auth/me/')
        return reply(authenticated ? 200 : 401, { user })
      if (path === '/api/auth/csrf/')
        return reply(200, { csrfToken: 'test-csrf' })
      if (path === '/api/auth/login/') {
        authenticated = true
        return reply(200, { user })
      }
      if (path === '/api/auth/logout/') {
        authenticated = false
        return reply(200, {})
      }
      if (path === '/api/clientes/') {
        const term = params.get('search') || ''
        return reply(
          200,
          paginated(
            clientes.filter((item) =>
              item.nome.toLowerCase().includes(term.toLowerCase()),
            ),
            url,
          ),
        )
      }
      if (/^\/api\/clientes\/\d+\/$/.test(path)) {
        const cliente = clientes.find(
          (item) => item.id === Number(path.split('/')[3]),
        )
        return cliente ? reply(200, cliente) : reply(404, {})
      }
      if (/resumo-financeiro/.test(path))
        return reply(200, {
          total_compras: '100.00',
          total_entradas_recebidas: '0.00',
          total_pago_parcelas: '0.00',
          total_efetivamente_pago: '0.00',
          saldo_devedor: '100.00',
          saldo_entrada_estornada: '0.00',
          parcelas_pendentes: 3,
          parcelas_vencidas: 0,
          parcelas_quitadas: 0,
        })
      if (path === '/api/parcelas/') return reply(200, paginated([], url))
      if (path === '/api/pagamentos/') {
        const venda = Number(params.get('venda'))
        const rows = []
        if (venda === 2)
          rows.push({ id: 1, tipo: 'entrada', parcela: null, valor: '20.00' })
        if (venda === 3)
          rows.push(
            { id: 2, tipo: 'parcela', parcela: 1, valor: '10.00' },
            { id: 3, tipo: 'parcela', parcela: 2, valor: '33.33' },
          )
        if (venda === 1 && cancelMode === 'impeded')
          rows.push({ id: 4, tipo: 'parcela', parcela: 1, valor: '5.00' })
        for (const row of rows)
          Object.assign(row, {
            venda,
            forma_pagamento: 'pix',
            data_pagamento: '2026-11-08T12:00:00Z',
            status: 'valido',
            motivo_estorno: '',
          })
        return reply(200, paginated(rows, url))
      }
      if (path === '/api/vendas/' && request.method() === 'GET') {
        filters.push(Object.fromEntries(params))
        if (listMode === 'offline') return route.abort('failed')
        if (listMode === 'forbidden') return reply(403, {})
        const rows = vendas.filter(
          (item) =>
            (!params.has('cliente') ||
              item.cliente === Number(params.get('cliente'))) &&
            (!params.has('status') || item.status === params.get('status')),
        )
        return reply(200, paginated(rows, url))
      }
      if (path === '/api/vendas/simular/') {
        assert.equal(request.headers()['x-csrftoken'], 'test-csrf')
        const input = request.postDataJSON()
        simulations.push(input)
        assert.equal('chave_idempotencia' in input, false)
        if (input.valor_entrada === '101.00')
          return reply(400, {
            valor_entrada: [
              'A entrada deve estar entre zero e o total da venda.',
            ],
          })
        if (input.total_vezes === 11)
          return reply(400, {
            total_vezes: [
              'O total da compra deve ser de 1 a 10 vezes, incluindo a entrada.',
            ],
          })
        if (input.valor_total === '6000.00' && input.valor_entrada === '0.00')
          return reply(400, {
            valor_entrada: [
              'Informe uma entrada para vendas a partir de R$ 5.600,00.',
            ],
          })
        const comEntrada = input.valor_entrada === '600.00'
        const parcelas = comEntrada
          ? ['03', '04', '05', '06', '07', '08', '09', '10', '11'].map(
              (mes, i) => ({
                numero: i + 1,
                vencimento: `2027-${mes}-02`,
                valor_original: '600.00',
              }),
            )
          : getParcelas(vendas[0]).map(
              ({ numero, vencimento, valor_original }) => ({
                numero,
                vencimento,
                valor_original,
              }),
            )
        ultimoPlano = {
          data_venda: input.data_venda ?? '2028-01-01',
          valor_total: input.valor_total,
          valor_entrada: input.valor_entrada,
          valor_financiado: comEntrada ? '5400.00' : '100.00',
          total_vezes: comEntrada ? 10 : 3,
          parcelas_futuras: parcelas.length,
          primeiro_vencimento: parcelas[0].vencimento,
          observacoes: input.observacoes,
          parcelas,
        }
        return reply(200, ultimoPlano)
      }
      if (path === '/api/vendas/' && request.method() === 'POST') {
        assert.equal(request.headers()['x-csrftoken'], 'test-csrf')
        writes.push(request.postDataJSON())
        await setTimeout(250)
        if (createMode === 'invalid')
          return reply(400, { cliente: ['Cliente não encontrado.'] })
        if (createMode === 'offline') return route.abort('failed')
        const venda = vendas[0]
        const parcelas = getParcelas(venda).map((p, i) => ({
          ...p,
          ...ultimoPlano.parcelas[i],
          ...(createMode === 'divergent' && i === 2
            ? { vencimento: '2028-04-01' }
            : {}),
        }))
        Object.assign(venda, {
          ...ultimoPlano,
          quantidade_parcelas: ultimoPlano.parcelas_futuras,
          parcelas,
        })
        return reply(201, venda)
      }
      const match = path.match(
        /^\/api\/vendas\/(\d+)\/(parcelas\/|cancelar\/)?$/,
      )
      if (match) {
        const venda = vendas.find((item) => item.id === Number(match[1]))
        if (!venda) return reply(404, {})
        if (match[2] === 'parcelas/')
          return reply(200, paginated(getParcelas(venda), url))
        if (match[2] === 'cancelar/') {
          assert.equal(request.headers()['x-csrftoken'], 'test-csrf')
          cancellations.push(request.postDataJSON())
          if (cancelMode === 'offline') return route.abort('failed')
          if (cancelMode === 'impeded')
            return reply(400, {
              venda: ['Estorne todos os recebimentos antes de cancelar.'],
            })
          venda.status = 'cancelada'
          venda.cancelada_em = '2026-11-08T12:00:00Z'
          venda.motivo_cancelamento = cancellations.at(-1).motivo
        }
        return reply(200, venda)
      }
      return reply(404, {})
    })
  }

  const button = (name) => page.getByRole('button', { name, exact: true })
  const visibleText = (text) =>
    page.getByText(text, { exact: true }).filter({ visible: true }).first()
  const heading = (name) => page.getByRole('heading', { name, exact: true })
  const dialog = page.getByRole('dialog')
  async function selectCliente(term, label) {
    const input = page.getByRole('combobox', { name: 'Cliente', exact: true })
    await input.click()
    await input.fill(term)
    await page.getByRole('option', { name: label, exact: true }).click()
  }
  async function fillVenda() {
    await page.getByLabel('Descrição da compra').fill('Compra para teste')
    await page.getByLabel('Valor total', { exact: true }).fill('100,00')
    await page.getByLabel('Quantidade total de vezes').fill('3')
    await page.getByLabel('Data da venda').fill('2028-01-01')
  }
  async function fillComEntrada() {
    await page.getByLabel('Descrição da compra').fill('Compra em dez vezes')
    await page.getByLabel('Valor total', { exact: true }).fill('6000,00')
    await page.getByLabel('Valor da entrada').fill('600,00')
    await page.getByLabel('Data da venda').fill('2027-01-31')
    await page.getByLabel('Quantidade total de vezes').fill('10')
    await page.getByLabel('Forma de recebimento da entrada').click()
    await page.getByRole('option', { name: 'PIX', exact: true }).click()
    await page.getByLabel('Observações').fill('Conferir plano com entrada')
  }
  async function checkLayout(name, modal = false) {
    await mkdir('tests/artifacts', { recursive: true })
    for (const width of [360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 1000 })
      await page.waitForFunction(
        () => document.documentElement.scrollWidth <= innerWidth,
      )
      if (modal) {
        await page.waitForFunction(() => {
          const element = document.querySelector('[role="dialog"]')
          if (!element) return false
          const { left, right, width } = element.getBoundingClientRect()
          return width > 0 && left >= 0 && right <= innerWidth
        })
      }
      if (width === 390 || width === 1440)
        await page.screenshot({
          path: `tests/artifacts/${name}-${width}.png`,
          fullPage: !modal && name !== 'vendas-lista',
          animations: 'disabled',
        })
    }
  }

  await page.goto(`${origin}/vendas/nova`)
  await page.waitForURL('**/login')
  await page
    .getByLabel('Usuário')
    .fill(process.env.COBRA_TEST_USER || 'operador-vendas')
  await page
    .getByLabel('Senha')
    .fill(process.env.COBRA_TEST_PASSWORD || 'senha-vendas')
  await button('Entrar').click()
  await page.waitForURL(`${origin}/`)

  if (realApi) {
    await page.goto(`${origin}/clientes/${process.env.COBRA_TEST_CLIENTE}`)
    await button('Nova venda para este cliente').click()
    await visibleText('Cliente Integração').waitFor()
    await fillVenda()
    await button('Revisar venda').click()
    await button('Confirmar venda').click()
    await page.waitForURL(/\/vendas\/\d+$/)
    await visibleText('31/01/2028').waitFor()
    await visibleText('29/02/2028').waitFor()
    await visibleText('31/03/2028').waitFor()
    await visibleText('R$\u00a033,34').waitFor()
    await page.getByRole('link', { name: 'Cliente Integração' }).click()
    await visibleText('R$\u00a0100,00').waitFor()
    await page.getByRole('link', { name: /^Venda #/ }).click()
    await button('Cancelar venda').click()
    await page.getByLabel('Motivo do cancelamento').fill('Teste integrado')
    await button('Confirmar cancelamento').click()
    await visibleText('Teste integrado').waitFor()
    await page.getByRole('link', { name: 'Cliente Integração' }).click()
    await visibleText('R$\u00a00,00').waitFor()
    await button('Nova venda para este cliente').click()
    await visibleText('Cliente Integração').waitFor()
    await fillComEntrada()
    await button('Simular parcelamento').click()
    await visibleText('02/03/2027').waitFor()
    await button('Revisar venda').click()
    const cronograma = dialog.getByRole('list', {
      name: 'Vencimentos e valores das parcelas',
    })
    assert.equal(await cronograma.getByRole('listitem').count(), 9)
    assert.equal(await cronograma.getByText('R$\u00a0600,00').count(), 9)
    await dialog.getByText('Conferir plano com entrada').waitFor()
    await dialog.getByText('Data da venda 31/01/2027.').waitFor()
    await page
      .getByText('Venda cancelada com sucesso.')
      .waitFor({ state: 'hidden' })
    await page
      .getByText('Venda registrada com sucesso.')
      .waitFor({ state: 'hidden' })
    await checkLayout('vendas-confirmacao-real', true)
    await button('Confirmar venda').click()
    await page.waitForURL(/\/vendas\/\d+$/)
    await visibleText('02/03/2027').waitFor()
    await visibleText('02/11/2027').waitFor()
    await visibleText('Conferir plano com entrada').waitFor()
    assert.equal(
      await page.getByText(/dados diferentes da simulação/).count(),
      0,
    )
  } else {
    await page.getByRole('menuitem', { name: 'Vendas' }).click()
    await heading('Vendas').waitFor()
    await page
      .getByRole('link', { name: 'Venda #1', exact: true })
      .filter({ visible: true })
      .waitFor()
    await page.locator('.ant-pagination-item-2').click()
    await page
      .getByRole('link', { name: 'Venda #26', exact: true })
      .filter({ visible: true })
      .waitFor()
    assert.equal(filters.at(-1).page, '2')
    await selectCliente('Bruno', 'Bruno Lima')
    await page
      .getByRole('link', { name: 'Venda #2', exact: true })
      .filter({ visible: true })
      .waitFor()
    assert.deepEqual(filters.at(-1), { page: '1', cliente: '2' })
    await page.locator('#venda-status').click()
    await page.getByRole('option', { name: 'Cancelada' }).click()
    await visibleText('Nenhuma venda encontrada').waitFor()
    assert.equal(filters.at(-1).status, 'cancelada')

    listMode = 'forbidden'
    await page.reload()
    await page.getByText(/Acesso negado/).waitFor()
    listMode = 'offline'
    await button('Tentar novamente').click()
    await page.getByText(/Não foi possível conectar/).waitFor()
    listMode = 'normal'
    await button('Tentar novamente').click()
    await page
      .getByRole('link', { name: 'Venda #1', exact: true })
      .filter({ visible: true })
      .waitFor()
    await checkLayout('vendas-lista')
    await page.setViewportSize({ width: 390, height: 1000 })
    await button('Abrir menu').click()
    await page.getByRole('menuitem', { name: 'Vendas' }).waitFor()
    await page.keyboard.press('Escape')
    await button('Nova venda').click()

    await button('Revisar venda').click()
    await visibleText('Selecione um cliente existente.').waitFor()
    await page.goto(`${origin}/vendas/nova?cliente=999`)
    await visibleText('Registro não encontrado.').waitFor()
    await selectCliente('Ana', 'Ana Silva')
    await fillVenda()
    await page.getByLabel('Valor total', { exact: true }).fill('0')
    await button('Revisar venda').click()
    await visibleText(
      'Informe um valor positivo com até duas casas decimais.',
    ).waitFor()
    await fillVenda()
    await page.getByLabel('Valor da entrada').fill('101,00')
    await button('Revisar venda').click()
    await visibleText(
      'A entrada deve estar entre zero e o total da venda.',
    ).waitFor()
    await page.getByLabel('Valor da entrada').fill('0')
    await page.getByLabel('Quantidade total de vezes').fill('11')
    await button('Revisar venda').click()
    await visibleText(
      'O total da compra deve ser de 1 a 10 vezes, incluindo a entrada.',
    ).waitFor()
    await page.getByLabel('Valor total', { exact: true }).fill('6000,00')
    await page.getByLabel('Quantidade total de vezes').fill('10')
    await button('Revisar venda').click()
    await visibleText(
      'Informe uma entrada para vendas a partir de R$ 5.600,00.',
    ).waitFor()
    await fillComEntrada()
    await button('Simular parcelamento').click()
    await visibleText('02/03/2027').waitFor()
    await button('Revisar venda').click()
    await dialog.getByText('Parcelas futuras').waitFor()
    await dialog.getByText('Total de vezes').waitFor()
    assert.equal(await dialog.getByRole('listitem').count(), 9)
    assert.equal(simulations.at(-1).total_vezes, 10)
    await button('Voltar ao formulário').click()
    await page.getByLabel('Valor da entrada').fill('0')
    await page.getByLabel('Observações').fill('')
    await fillVenda()
    await page.getByLabel('Data da venda').fill('')
    await button('Simular parcelamento').click()
    await visibleText('R$\u00a033,34').waitFor()
    await checkLayout('vendas-formulario')
    await button('Revisar venda').click()
    await dialog.waitFor()
    assert.equal(writes.length, 0)
    await checkLayout('vendas-confirmacao', true)
    await button('Confirmar venda').click()
    await visibleText('Cliente não encontrado.').waitFor()
    assert.equal(
      await page.getByLabel('Valor total', { exact: true }).inputValue(),
      '100,00',
    )
    createMode = 'offline'
    await button('Revisar venda').click()
    await button('Confirmar venda').evaluate((element) => {
      element.click()
      element.click()
    })
    await dialog.getByText(/Não foi possível conectar/).waitFor()
    assert.equal(writes.length, 2)
    createMode = 'divergent'
    await button('Confirmar venda').click()
    await page.waitForURL('**/vendas/1')
    assert.equal(writes.length, 3)
    assert.deepEqual(writes[1], writes[2])
    assert.match(writes[2].chave_idempotencia, /^[0-9a-f-]{36}$/i)
    assert.equal(writes[2].data_venda, '2028-01-01')
    assert.equal(writes[2].primeiro_vencimento, '2028-01-31')
    assert.equal(writes[2].total_vezes, 3)
    assert.equal('data_venda' in simulations.at(-1), false)
    await page.getByText(/dados diferentes da simulação/).waitFor()
    await visibleText('01/04/2028').waitFor()
    assert.equal(writes.length, 3)
    await visibleText('Em aberto').waitFor()
    await page.goto(`${origin}/vendas/3`)
    await visibleText('Parcialmente paga').waitFor()
    await visibleText('Quitada').waitFor()
    await visibleText('Vencida').waitFor()
    await checkLayout('vendas-detalhe')
    await page.goto(`${origin}/vendas/2`)
    await visibleText('Cancelamento indisponível').waitFor()
    await visibleText('PIX').waitFor()
    await visibleText('11').waitFor()
    await visibleText('15/10/2028').waitFor()
    assert.equal(await button('Cancelar venda').count(), 0)
    await page.getByRole('link', { name: 'Bruno Lima' }).click()
    await heading('Bruno Lima').waitFor()
    await button('Nova venda para este cliente').click()
    await page.waitForURL('**/vendas/nova?cliente=2')
    await visibleText('Bruno Lima').waitFor()
    await page.goto(`${origin}/vendas/1`)
    await button('Cancelar venda').click()
    await dialog.waitFor()
    assert.equal(cancellations.length, 0)
    assert.equal(await button('Confirmar cancelamento').isDisabled(), true)
    await page
      .getByLabel('Motivo do cancelamento')
      .fill('Registro em duplicidade')
    await checkLayout('vendas-cancelamento', true)
    await button('Confirmar cancelamento').click()
    await dialog.getByText(/Não foi possível conectar/).waitFor()
    cancelMode = 'impeded'
    await button('Confirmar cancelamento').click()
    await dialog.getByText(/Estorne todos os recebimentos/).waitFor()
    await button('Voltar').click()
    await visibleText('Cancelamento indisponível').waitFor()
    cancelMode = 'success'
    await page.reload()
    await button('Cancelar venda').click()
    await page
      .getByLabel('Motivo do cancelamento')
      .fill('Registro em duplicidade')
    await button('Confirmar cancelamento').click()
    await visibleText('Registro em duplicidade').waitFor()
    await visibleText('Venda cancelada').waitFor()
    assert.equal(cancellations.length, 3)
    assert.deepEqual(cancellations[0], cancellations[2])
  }
  await button('Sair').click()
  await page.waitForURL('**/login')
  assert.deepEqual(errors, [])
  console.log(
    realApi
      ? 'Vendas com Django real: OK'
      : 'Vendas no navegador e responsividade: OK',
  )
} finally {
  if (browser) await browser.close()
  server.kill()
}
