import type { Parcela, Venda } from './clientes'

export const formasPagamento = {
  dinheiro: 'Dinheiro',
  pix: 'PIX',
  cartao: 'Cartão',
  transferencia: 'Transferência',
  outro: 'Outro',
} as const

export type FormaPagamento = keyof typeof formasPagamento

export interface VendaInput {
  cliente: number
  itens: [{ descricao: string; quantidade: 1; valor_unitario: string }]
  valor_total: string
  valor_entrada: string
  forma_entrada?: FormaPagamento
  total_vezes: number
  primeiro_vencimento?: string | null
  data_venda?: string
  observacoes: string
}

export interface VendaPlano {
  data_venda: string
  valor_total: string
  valor_entrada: string
  valor_financiado: string
  total_vezes: number
  parcelas_futuras: number
  primeiro_vencimento: string | null
  observacoes: string
  parcelas: Pick<Parcela, 'numero' | 'vencimento' | 'valor_original'>[]
}

export interface VendaDetalhe extends Venda {
  primeiro_vencimento: string | null
  parcelas: Parcela[]
  observacoes: string
  cancelada_em: string | null
  motivo_cancelamento: string
  itens: {
    id: number
    descricao: string
    quantidade: number
    valor_total: string
  }[]
}

export interface Pagamento {
  id: number
  tipo: 'entrada' | 'parcela'
  parcela: number | null
  valor: string
  forma_pagamento: FormaPagamento
  data_pagamento: string
  status: 'valido' | 'estornado'
  motivo_estorno: string
}
