import { Card, Empty, Pagination, Tabs, Tag, Typography } from 'antd'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { QueryState } from '@/components/QueryState'
import { useApiQuery } from '@/hooks/useApiQuery'
import { clientesService } from '@/services/clientes'
import { dateDisplay, money } from '@/utils/format'

function Sales({ id }: { id: string }) {
  const [page, setPage] = useState(1)
  const query = useApiQuery(`vendas:${id}:${page}`, () =>
    clientesService.sales(id, page),
  )
  return (
    <>
      <QueryState {...query} />
      {query.data && (
        <>
          {!query.data.results.length && (
            <Empty description="Nenhuma venda registrada" />
          )}
          <div className="history-grid">
            {query.data.results.map((venda) => (
              <Card size="small" key={venda.id}>
                <div className="client-card-heading">
                  <strong>
                    <Link to={`/vendas/${venda.id}`}>Venda #{venda.id}</Link>
                  </strong>
                  <Tag color={venda.status === 'ativa' ? 'blue' : 'default'}>
                    {venda.status === 'ativa' ? 'Ativa' : 'Cancelada'}
                  </Tag>
                </div>
                <p>{dateDisplay(venda.data_venda)}</p>
                <p>
                  Total da venda: <strong>{money(venda.valor_total)}</strong>
                </p>
                <p>Entrada prevista: {money(venda.valor_entrada)}</p>
                <p>Valor financiado: {money(venda.valor_financiado)}</p>
                <p>{venda.quantidade_parcelas} parcela(s)</p>
              </Card>
            ))}
          </div>
          <div className="pagination-row">
            <span>{query.data.count} venda(s)</span>
            <Pagination
              current={page}
              pageSize={25}
              total={query.data.count}
              showSizeChanger={false}
              onChange={setPage}
            />
          </div>
        </>
      )}
    </>
  )
}
function Installments({ id }: { id: string }) {
  const [page, setPage] = useState(1)
  const query = useApiQuery(`parcelas:${id}:${page}`, () =>
    clientesService.installments(id, page),
  )
  const labels = {
    pendente: 'Pendente',
    parcial: 'Parcial',
    vencida: 'Vencida',
    paga: 'Paga',
  }
  return (
    <>
      <QueryState {...query} />
      {query.data && (
        <>
          {!query.data.results.length && (
            <Empty description="Nenhuma parcela registrada" />
          )}
          <div className="history-grid">
            {query.data.results.map((parcela) => (
              <Card size="small" key={parcela.id}>
                <div className="client-card-heading">
                  <strong>
                    Parcela {parcela.numero} · Venda #{parcela.venda}
                  </strong>
                  <Tag
                    color={
                      parcela.status === 'vencida'
                        ? 'red'
                        : parcela.status === 'paga'
                          ? 'green'
                          : 'blue'
                    }
                  >
                    {labels[parcela.status]}
                  </Tag>
                </div>
                {parcela.venda_status === 'cancelada' && (
                  <Tag>Venda cancelada · fora do resumo</Tag>
                )}
                <p>Vencimento: {dateDisplay(parcela.vencimento)}</p>
                <p>Valor original: {money(parcela.valor_original)}</p>
                <p>Pago: {money(parcela.valor_pago)}</p>
                <p>
                  Saldo: <strong>{money(parcela.saldo_restante)}</strong>
                </p>
              </Card>
            ))}
          </div>
          <div className="pagination-row">
            <span>{query.data.count} parcela(s)</span>
            <Pagination
              current={page}
              pageSize={25}
              total={query.data.count}
              showSizeChanger={false}
              onChange={setPage}
            />
          </div>
        </>
      )}
    </>
  )
}
export function ClienteHistory({ id }: { id: string }) {
  return (
    <Card title="Histórico financeiro">
      <Typography.Paragraph type="secondary">
        O histórico inclui vendas canceladas, identificadas abaixo. Esses
        registros não integram o resumo financeiro.
      </Typography.Paragraph>
      <Tabs
        items={[
          { key: 'vendas', label: 'Vendas', children: <Sales id={id} /> },
          {
            key: 'parcelas',
            label: 'Parcelas',
            children: <Installments id={id} />,
          },
        ]}
      />
    </Card>
  )
}
