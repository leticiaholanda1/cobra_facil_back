import { Card, Empty, Pagination, Table, Tag } from 'antd'
import type { TableColumnsType } from 'antd'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useApiQuery } from '@/hooks/useApiQuery'
import { clientesService } from '@/services/clientes'
import type { Paginated, Parcela, Venda } from '@/types/clientes'

export function VendaStatus({ status }: { status: Venda['status'] }) {
  return (
    <Tag color={status === 'ativa' ? 'blue' : 'default'}>
      {status === 'ativa' ? 'Ativa' : 'Cancelada'}
    </Tag>
  )
}

const parcelaStatus = {
  pendente: { label: 'Em aberto', color: 'blue' },
  parcial: { label: 'Parcialmente paga', color: 'gold' },
  paga: { label: 'Quitada', color: 'green' },
  vencida: { label: 'Vencida', color: 'red' },
}

export function ParcelaStatus({ parcela }: { parcela: Parcela }) {
  const { color, label } = parcelaStatus[parcela.status]
  return (
    <>
      {parcela.venda_status === 'cancelada' && <Tag>Venda cancelada</Tag>}
      <Tag color={color}>{label}</Tag>
    </>
  )
}

export function ClienteVendaLink({ id }: { id: number }) {
  const query = useApiQuery(`cliente:${id}`, () =>
    clientesService.get(String(id)),
  )
  return (
    <Link to={`/clientes/${id}`}>{query.data?.nome ?? `Cliente #${id}`}</Link>
  )
}

export function FinanceiroPaginacao({
  count,
  page,
  onChange,
}: {
  count: number
  page: number
  onChange: (page: number) => void
}) {
  if (count <= 25) return null
  return (
    <div className="pagination-row">
      <span>{count} registros</span>
      <Pagination
        current={page}
        pageSize={25}
        total={count}
        showSizeChanger={false}
        showLessItems
        onChange={onChange}
      />
    </div>
  )
}

export function Registros<T extends { id: number }>({
  data,
  page,
  onChange,
  columns,
  renderCard,
  empty,
}: {
  data: Paginated<T>
  page: number
  onChange: (page: number) => void
  columns: TableColumnsType<T>
  renderCard: (item: T) => ReactNode
  empty: string
}) {
  return (
    <>
      {data.results.length === 0 ? (
        <Empty description={empty} />
      ) : (
        <>
          <div className="desktop-vendas">
            <Table<T>
              rowKey="id"
              columns={columns}
              dataSource={data.results}
              pagination={false}
              tableLayout="fixed"
            />
          </div>
          <div className="mobile-vendas history-grid">
            {data.results.map((item) => (
              <Card size="small" key={item.id}>
                {renderCard(item)}
              </Card>
            ))}
          </div>
        </>
      )}
      <FinanceiroPaginacao count={data.count} page={page} onChange={onChange} />
    </>
  )
}
