export interface ClienteInput {
  nome: string
  cpf: string | null
  telefone: string
  whatsapp: string
  email: string
  cep: string
  logradouro: string
  numero: string
  complemento: string
  bairro: string
  cidade: string
  estado: string
  observacoes: string
  ativo: boolean
}
export interface Cliente extends ClienteInput {
  id: number
  criado_em: string
  atualizado_em: string
}
export interface Paginated<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}
export interface ResumoFinanceiro {
  total_compras: string
  total_entradas_recebidas: string
  total_pago_parcelas: string
  total_efetivamente_pago: string
  saldo_devedor: string
  saldo_entrada_estornada: string
  parcelas_pendentes: number
  parcelas_vencidas: number
  parcelas_quitadas: number
}
// Projeções dos campos efetivamente utilizados dos serializers financeiros.
export interface Venda {
  id: number
  cliente: number
  data_venda: string
  valor_total: string
  valor_entrada: string
  valor_financiado: string
  quantidade_parcelas: number
  total_vezes: number
  parcelas_futuras: number
  status: 'ativa' | 'cancelada'
}
export interface Parcela {
  id: number
  venda: number
  cliente: number
  venda_status: 'ativa' | 'cancelada'
  numero: number
  vencimento: string
  valor_original: string
  valor_pago: string
  saldo_restante: string
  status: 'pendente' | 'parcial' | 'vencida' | 'paga'
}
