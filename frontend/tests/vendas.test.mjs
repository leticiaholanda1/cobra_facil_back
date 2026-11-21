import assert from 'node:assert/strict'
import test from 'node:test'
import {
  fixarDadosSimulados,
  planoConfere,
  prepararVenda,
} from '../src/utils/vendaForm.ts'

const cliente = { id: 9, ativo: true }
const fields = {
  descricao: '  Compra  ',
  valor_total: '6000,00',
  valor_entrada: '600,00',
  forma_entrada: 'pix',
  total_vezes: '10',
  data_venda: '',
  observacoes: '  Entrega combinada  ',
}

test('envia o total de vezes e os dados informados sem calcular um plano local', () => {
  const { input } = prepararVenda(fields, cliente)
  assert.deepEqual(JSON.parse(JSON.stringify(input)), {
    cliente: 9,
    itens: [{ descricao: 'Compra', quantidade: 1, valor_unitario: '6000.00' }],
    valor_total: '6000.00',
    valor_entrada: '600.00',
    forma_entrada: 'pix',
    total_vezes: 10,
    observacoes: 'Entrega combinada',
  })
  const semEntrada = prepararVenda(
    { ...fields, valor_total: '5599,99', valor_entrada: '0' },
    cliente,
  ).input
  assert.equal(semEntrada.forma_entrada, undefined)
  assert.equal(semEntrada.total_vezes, 10)
  const aVista = prepararVenda(
    { ...fields, valor_entrada: '6000' },
    cliente,
  ).input
  assert.equal(aVista.total_vezes, 1)
})

test('valida o formato de entrada antes de pedir a simulação', () => {
  for (const [campo, valor] of [
    ['valor_total', '0'],
    ['valor_entrada', '0,001'],
    ['total_vezes', '2.5'],
  ]) {
    const result = prepararVenda({ ...fields, [campo]: valor }, cliente)
    assert.ok(result.errors[campo])
    assert.equal(result.input, undefined)
  }
  assert.ok(prepararVenda(fields, { ...cliente, ativo: false }).errors.cliente)
})

test('fixa a data efetiva e detecta divergências nos valores e vencimentos persistidos', () => {
  const { input } = prepararVenda(fields, cliente)
  const plano = {
    data_venda: '2027-01-31',
    valor_total: '6000.00',
    valor_entrada: '600.00',
    valor_financiado: '5400.00',
    total_vezes: 10,
    parcelas_futuras: 9,
    primeiro_vencimento: '2027-03-02',
    observacoes: 'Entrega combinada',
    parcelas: [
      { numero: 1, vencimento: '2027-03-02', valor_original: '600.00' },
    ],
  }
  const confirmado = fixarDadosSimulados(input, plano)
  assert.equal(confirmado.data_venda, '2027-01-31')
  assert.equal(confirmado.primeiro_vencimento, '2027-03-02')
  const venda = {
    ...plano,
    cliente: input.cliente,
    quantidade_parcelas: 9,
    itens: [{ ...input.itens[0], valor_total: '6000.00' }],
  }
  assert.equal(planoConfere(venda, plano, confirmado), true)
  for (const override of [
    { vencimento: '2027-03-03' },
    { valor_original: '600.01' },
  ]) {
    const parcelas = [{ ...plano.parcelas[0], ...override }]
    assert.equal(planoConfere({ ...venda, parcelas }, plano, confirmado), false)
  }
})
