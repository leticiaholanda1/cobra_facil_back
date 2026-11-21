import { api } from '@/services/api'
import { vendasService } from '@/services/vendas'
import type {
  Cliente,
  ClienteInput,
  Paginated,
  Parcela,
  ResumoFinanceiro,
} from '@/types/clientes'

export const clientesService = {
  async list(search: string, page: number, ativo?: boolean) {
    return (
      await api.get<Paginated<Cliente>>('/api/clientes/', {
        params: { search, page, ativo },
      })
    ).data
  },
  async get(id: string) {
    return (await api.get<Cliente>(`/api/clientes/${id}/`)).data
  },
  async save(values: ClienteInput, id?: number) {
    return id
      ? (await api.patch<Cliente>(`/api/clientes/${id}/`, values)).data
      : (await api.post<Cliente>('/api/clientes/', values)).data
  },
  async summary(id: string) {
    return (
      await api.get<ResumoFinanceiro>(`/api/clientes/${id}/resumo-financeiro/`)
    ).data
  },
  async sales(id: string, page: number) {
    return vendasService.list(page, id)
  },
  async installments(id: string, page: number) {
    return (
      await api.get<Paginated<Parcela>>('/api/parcelas/', {
        params: { cliente: id, page },
      })
    ).data
  },
}
