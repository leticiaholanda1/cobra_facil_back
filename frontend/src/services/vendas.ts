import { api } from '@/services/api'
import { prepareCsrf } from '@/services/auth'
import type { Paginated, Parcela, Venda } from '@/types/clientes'
import type {
  Pagamento,
  VendaDetalhe,
  VendaInput,
  VendaPlano,
} from '@/types/vendas'

export const vendasService = {
  async list(
    page: number,
    cliente?: number | string,
    status?: Venda['status'],
  ) {
    return (
      await api.get<Paginated<Venda>>('/api/vendas/', {
        params: { page, cliente, status },
      })
    ).data
  },
  async get(id: string) {
    return (await api.get<VendaDetalhe>(`/api/vendas/${id}/`)).data
  },
  async simulate(input: VendaInput) {
    const headers = await prepareCsrf()
    return (
      await api.post<VendaPlano>('/api/vendas/simular/', input, { headers })
    ).data
  },
  async create(input: VendaInput, chave_idempotencia: string) {
    const headers = await prepareCsrf()
    return (
      await api.post<VendaDetalhe>(
        '/api/vendas/',
        {
          ...input,
          chave_idempotencia,
        },
        { headers },
      )
    ).data
  },
  async installments(id: string, page: number) {
    return (
      await api.get<Paginated<Parcela>>(`/api/vendas/${id}/parcelas/`, {
        params: { page },
      })
    ).data
  },
  async payments(id: string, page: number, status?: Pagamento['status']) {
    return (
      await api.get<Paginated<Pagamento>>('/api/pagamentos/', {
        params: { venda: id, page, status },
      })
    ).data
  },
  async cancel(id: string, motivo: string) {
    const headers = await prepareCsrf()
    return (
      await api.post<VendaDetalhe>(
        `/api/vendas/${id}/cancelar/`,
        { motivo },
        { headers },
      )
    ).data
  },
}
