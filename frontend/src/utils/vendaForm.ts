import type {
  FormaPagamento,
  VendaDetalhe,
  VendaInput,
  VendaPlano,
} from '../types/vendas'
import { decimal, parseCentavos } from './parcelamento.ts'

export interface VendaFields {
  descricao: string
  valor_total: string
  valor_entrada: string
  forma_entrada?: FormaPagamento
  total_vezes: string
  data_venda: string
  observacoes: string
}

export function prepararVenda(
  fields: VendaFields,
  cliente?: { id: number; ativo: boolean },
) {
  const errors: Record<string, string[]> = {}
  const total = parseCentavos(fields.valor_total)
  const entrada = parseCentavos(fields.valor_entrada)
  const aVista = total !== null && total > 0 && total === entrada
  const descricao = fields.descricao.trim()
  const vezes = aVista ? 1 : Number(fields.total_vezes)

  if (!cliente) errors.cliente = ['Selecione um cliente existente.']
  else if (!cliente.ativo)
    errors.cliente = ['O cliente deve estar ativo para registrar uma venda.']
  if (!descricao) errors.itens = ['Informe a descrição da compra.']
  if (total === null || total <= 0)
    errors.valor_total = [
      'Informe um valor positivo com até duas casas decimais.',
    ]
  if (entrada === null)
    errors.valor_entrada = [
      'Informe um valor a partir de zero com até duas casas decimais.',
    ]
  if (!aVista && !/^\d+$/.test(fields.total_vezes))
    errors.total_vezes = ['Informe uma quantidade inteira.']

  if (
    !cliente ||
    total === null ||
    entrada === null ||
    Object.keys(errors).length
  )
    return { errors }

  const input: VendaInput = {
    cliente: cliente.id,
    itens: [{ descricao, quantidade: 1, valor_unitario: decimal(total) }],
    valor_total: decimal(total),
    valor_entrada: decimal(entrada),
    forma_entrada: entrada ? fields.forma_entrada : undefined,
    total_vezes: vezes,
    data_venda: fields.data_venda || undefined,
    observacoes: fields.observacoes.trim(),
  }
  return { errors, input }
}

export function fixarDadosSimulados(
  input: VendaInput,
  plano: VendaPlano,
): VendaInput {
  return {
    ...input,
    data_venda: plano.data_venda,
    primeiro_vencimento: plano.primeiro_vencimento,
  }
}

export function planoConfere(
  venda: VendaDetalhe,
  plano: VendaPlano,
  input: VendaInput,
) {
  return (
    venda.cliente === input.cliente &&
    venda.data_venda === plano.data_venda &&
    venda.valor_total === plano.valor_total &&
    venda.valor_entrada === plano.valor_entrada &&
    venda.valor_financiado === plano.valor_financiado &&
    venda.total_vezes === plano.total_vezes &&
    venda.parcelas_futuras === plano.parcelas_futuras &&
    venda.quantidade_parcelas === plano.parcelas_futuras &&
    venda.primeiro_vencimento === plano.primeiro_vencimento &&
    venda.observacoes === plano.observacoes &&
    venda.itens?.length === 1 &&
    venda.itens[0]?.descricao === input.itens[0].descricao &&
    venda.itens[0]?.quantidade === 1 &&
    venda.itens[0]?.valor_total === input.itens[0].valor_unitario &&
    venda.parcelas?.length === plano.parcelas.length &&
    plano.parcelas.every(({ numero, vencimento, valor_original }, index) => {
      const parcela = venda.parcelas[index]
      return (
        parcela?.numero === numero &&
        parcela.vencimento === vencimento &&
        parcela.valor_original === valor_original
      )
    })
  )
}
