import { useState } from 'react'
import { Button, Card, Form, Select, Typography } from 'antd'
import type { TableColumnsType } from 'antd'
import { Plus } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { QueryState } from '@/components/QueryState'
import { ClienteSelect } from '@/components/vendas/ClienteSelect'
import type { ClienteOption } from '@/components/vendas/ClienteSelect'
import {
  ClienteVendaLink,
  Registros,
  VendaStatus,
} from '@/components/vendas/VendasUI'
import { useApiQuery } from '@/hooks/useApiQuery'
import { vendasService } from '@/services/vendas'
import type { Venda } from '@/types/clientes'
import { dateDisplay, money } from '@/utils/format'

const detalhe = (venda: Venda) => (
  <Link to={`/vendas/${venda.id}`}>Venda #{venda.id}</Link>
)
const columns: TableColumnsType<Venda> = [
  { title: 'Venda', width: '12%', render: (_, venda) => detalhe(venda) },
  {
    title: 'Cliente',
    width: '22%',
    render: (_, venda) => <ClienteVendaLink id={venda.cliente} />,
  },
  { title: 'Data', dataIndex: 'data_venda', width: '14%', render: dateDisplay },
  { title: 'Total', dataIndex: 'valor_total', width: '14%', render: money },
  { title: 'Entrada', dataIndex: 'valor_entrada', width: '14%', render: money },
  { title: 'Parcelas', dataIndex: 'quantidade_parcelas', width: '12%' },
  {
    title: 'Situação',
    render: (_, venda) => <VendaStatus status={venda.status} />,
  },
]

export function VendasPage() {
  const navigate = useNavigate()
  const [cliente, setCliente] = useState<ClienteOption>()
  const [status, setStatus] = useState<Venda['status']>()
  const [page, setPage] = useState(1)
  const query = useApiQuery(
    `vendas-lista:${cliente?.id ?? ''}:${status ?? ''}:${page}`,
    () => vendasService.list(page, cliente?.id, status),
  )

  return (
    <section className="detail-stack">
      <div className="page-heading">
        <Typography.Title level={1}>Vendas</Typography.Title>
        <Button
          type="primary"
          size="large"
          icon={<Plus size={18} />}
          onClick={() => navigate('/vendas/nova')}
        >
          Nova venda
        </Button>
      </div>
      <Card>
        <Form layout="vertical" className="sale-filter">
          <Form.Item label="Cliente" htmlFor="venda-cliente">
            <ClienteSelect
              value={cliente}
              onChange={(value) => {
                setCliente(value)
                setPage(1)
              }}
            />
          </Form.Item>
          <Form.Item label="Situação" htmlFor="venda-status">
            <Select<Venda['status']>
              id="venda-status"
              virtual={false}
              value={status}
              placeholder="Todas as situações"
              allowClear
              options={[
                { label: 'Ativa', value: 'ativa' },
                { label: 'Cancelada', value: 'cancelada' },
              ]}
              onChange={(value) => {
                setStatus(value)
                setPage(1)
              }}
            />
          </Form.Item>
        </Form>
        <QueryState {...query} />
        {query.data && (
          <Registros
            data={query.data}
            page={page}
            onChange={setPage}
            columns={columns}
            empty="Nenhuma venda encontrada"
            renderCard={(venda) => (
              <>
                <div className="client-card-heading">
                  <strong>{detalhe(venda)}</strong>
                  <VendaStatus status={venda.status} />
                </div>
                <p>
                  <ClienteVendaLink id={venda.cliente} /> ·{' '}
                  {dateDisplay(venda.data_venda)}
                </p>
                <div className="sale-card-values">
                  <div>
                    Total <strong>{money(venda.valor_total)}</strong>
                  </div>
                  <div>
                    Entrada <strong>{money(venda.valor_entrada)}</strong>
                  </div>
                  <div>
                    Parcelas <strong>{venda.quantidade_parcelas}</strong>
                  </div>
                </div>
              </>
            )}
          />
        )}
      </Card>
    </section>
  )
}
