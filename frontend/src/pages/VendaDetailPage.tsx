import { useRef, useState } from 'react'
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  List,
  Modal,
  Tag,
  Typography,
} from 'antd'
import type { TableColumnsType } from 'antd'
import { ArrowLeft } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { QueryState } from '@/components/QueryState'
import {
  ClienteVendaLink,
  ParcelaStatus,
  Registros,
  VendaStatus,
} from '@/components/vendas/VendasUI'
import { useApiQuery } from '@/hooks/useApiQuery'
import { vendasService } from '@/services/vendas'
import type { Parcela } from '@/types/clientes'
import { formasPagamento } from '@/types/vendas'
import type { Pagamento } from '@/types/vendas'
import { apiError, validationErrors } from '@/utils/apiError'
import { dateDisplay, money } from '@/utils/format'

const installmentsColumns: TableColumnsType<Parcela> = [
  { title: 'Parcela', dataIndex: 'numero', width: '10%' },
  { title: 'Vencimento', dataIndex: 'vencimento', render: dateDisplay },
  { title: 'Valor original', dataIndex: 'valor_original', render: money },
  { title: 'Valor pago', dataIndex: 'valor_pago', render: money },
  { title: 'Saldo restante', dataIndex: 'saldo_restante', render: money },
  {
    title: 'Situação',
    width: '24%',
    render: (_, parcela) => <ParcelaStatus parcela={parcela} />,
  },
]

function Parcelas({ id }: { id: string }) {
  const [page, setPage] = useState(1)
  const query = useApiQuery(`venda-parcelas:${id}:${page}`, () =>
    vendasService.installments(id, page),
  )
  return (
    <Card title="Parcelas" id="parcelas">
      <QueryState {...query} />
      {query.data && (
        <Registros
          data={query.data}
          page={page}
          onChange={setPage}
          columns={installmentsColumns}
          empty="Esta venda não tem parcelas"
          renderCard={(parcela) => (
            <>
              <div className="client-card-heading">
                <strong>Parcela {parcela.numero}</strong>
              </div>
              <p>
                <ParcelaStatus parcela={parcela} />
              </p>
              <p>Vencimento em {dateDisplay(parcela.vencimento)}</p>
              <div className="sale-card-values">
                <div>
                  Valor original{' '}
                  <strong>{money(parcela.valor_original)}</strong>
                </div>
                <div>
                  Valor pago <strong>{money(parcela.valor_pago)}</strong>
                </div>
                <div>
                  Saldo restante{' '}
                  <strong>{money(parcela.saldo_restante)}</strong>
                </div>
              </div>
            </>
          )}
        />
      )}
    </Card>
  )
}

const paymentLabel = (item: Pagamento) =>
  item.tipo === 'entrada' ? 'Entrada' : `Parcela #${item.parcela}`
const paymentStatus = (item: Pagamento) =>
  item.status === 'valido' ? (
    <Tag color="green">Válido</Tag>
  ) : (
    <>
      <Tag>Estornado</Tag>
      {item.motivo_estorno}
    </>
  )
const paymentColumns: TableColumnsType<Pagamento> = [
  { title: 'Pagamento', render: (_, item) => paymentLabel(item) },
  { title: 'Data', dataIndex: 'data_pagamento', render: dateDisplay },
  { title: 'Valor', dataIndex: 'valor', render: money },
  {
    title: 'Forma',
    render: (_, item) => formasPagamento[item.forma_pagamento],
  },
  { title: 'Situação', width: '28%', render: (_, item) => paymentStatus(item) },
]

function Pagamentos({ id }: { id: string }) {
  const [page, setPage] = useState(1)
  const query = useApiQuery(`venda-pagamentos:${id}:${page}`, () =>
    vendasService.payments(id, page),
  )
  return (
    <Card title="Histórico de pagamentos">
      <QueryState {...query} />
      {query.data && (
        <Registros
          data={query.data}
          page={page}
          onChange={setPage}
          columns={paymentColumns}
          empty="Nenhum pagamento registrado"
          renderCard={(item) => (
            <>
              <div className="client-card-heading">
                <strong>{paymentLabel(item)}</strong>
                <strong>{money(item.valor)}</strong>
              </div>
              <p>
                {formasPagamento[item.forma_pagamento]} ·{' '}
                {dateDisplay(item.data_pagamento)}
              </p>
              <div>{paymentStatus(item)}</div>
            </>
          )}
        />
      )}
    </Card>
  )
}

function Cancelamento({
  id,
  onCancelled,
}: {
  id: string
  onCancelled: () => void
}) {
  const { message } = App.useApp()
  const eligible = useApiQuery(`venda-pagamentos-validos:${id}`, () =>
    vendasService.payments(id, 1, 'valido'),
  )
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState('')
  const inFlight = useRef(false)

  async function cancelar() {
    if (inFlight.current || !motivo.trim()) return
    inFlight.current = true
    setSaving(true)
    setError('')
    try {
      await vendasService.cancel(id, motivo.trim())
      setOpen(false)
      void message.success('Venda cancelada com sucesso.')
      onCancelled()
    } catch (failure) {
      const validation = validationErrors(failure)
      setError(
        validation.length
          ? validation.flatMap((item) => item.errors).join(' ')
          : apiError(failure),
      )
      if (validation.some((item) => item.name === 'venda')) eligible.reload()
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  return (
    <Card title="Cancelamento">
      <QueryState {...eligible} />
      {eligible.data &&
        (eligible.data.count > 0 ? (
          <Alert
            type="warning"
            showIcon
            title="Cancelamento indisponível"
            description="Estorne todos os recebimentos, inclusive a entrada, antes de cancelar a venda."
          />
        ) : (
          <Button danger onClick={() => setOpen(true)}>
            Cancelar venda
          </Button>
        ))}
      <Modal
        title="Cancelar venda"
        open={open}
        okText="Confirmar cancelamento"
        cancelText="Voltar"
        okButtonProps={{
          danger: true,
          'aria-label': 'Confirmar cancelamento',
          disabled: !motivo.trim() || eligible.data?.count !== 0,
        }}
        confirmLoading={saving}
        cancelButtonProps={{ disabled: saving }}
        closable={!saving}
        keyboard={!saving}
        mask={{ closable: !saving }}
        onOk={() => void cancelar()}
        onCancel={() => {
          if (!inFlight.current) {
            setOpen(false)
            setError('')
          }
        }}
      >
        <Typography.Paragraph>
          O cancelamento altera a situação financeira do cliente. A venda
          permanece no histórico e a operação não faz reembolsos automáticos.
        </Typography.Paragraph>
        {error && (
          <Alert
            className="auth-alert"
            title={error}
            type="error"
            showIcon
            role="alert"
          />
        )}
        <Form layout="vertical" disabled={saving}>
          <Form.Item label="Motivo do cancelamento" htmlFor="motivo" required>
            <Input.TextArea
              id="motivo"
              value={motivo}
              onChange={(event) => setMotivo(event.target.value)}
              rows={3}
            />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}

export function VendaDetailPage() {
  const { id = '' } = useParams()
  return <VendaDetail key={id} id={id} />
}

function VendaDetail({ id }: { id: string }) {
  const { state } = useLocation()
  const valid = /^[1-9]\d*$/.test(id)
  const query = useApiQuery(`venda-detalhe:${id}`, () =>
    valid ? vendasService.get(id) : Promise.resolve(undefined),
  )
  const venda = query.data
  return (
    <section className="detail-stack">
      <Link to="/vendas" className="back-link">
        <ArrowLeft size={17} /> Voltar para vendas
      </Link>
      {valid ? (
        <QueryState {...query} />
      ) : (
        <Alert title="Venda não encontrada." type="error" showIcon />
      )}
      {venda && (
        <>
          <div className="page-heading">
            <div>
              <Typography.Title level={1}>Venda #{venda.id}</Typography.Title>
              <VendaStatus status={venda.status} />
            </div>
            <a href="#parcelas">Ver parcelas da venda</a>
          </div>
          {state?.divergencia === true && (
            <Alert
              type="warning"
              showIcon
              title="A venda foi registrada com dados diferentes da simulação."
              description="Confira os valores e vencimentos persistidos abaixo."
            />
          )}
          <Card title="Dados da venda">
            <Descriptions
              column={{ xs: 1, sm: 2, xl: 3 }}
              items={[
                {
                  key: 'cliente',
                  label: 'Cliente',
                  children: <ClienteVendaLink id={venda.cliente} />,
                },
                {
                  key: 'data',
                  label: 'Data da venda',
                  children: dateDisplay(venda.data_venda),
                },
                {
                  key: 'total',
                  label: 'Valor total',
                  children: money(venda.valor_total),
                },
                {
                  key: 'entrada',
                  label: 'Entrada registrada',
                  children: money(venda.valor_entrada),
                },
                {
                  key: 'financiado',
                  label: 'Saldo parcelado na venda',
                  children: money(venda.valor_financiado),
                },
                {
                  key: 'quantidade',
                  label: 'Parcelas futuras',
                  children: venda.parcelas_futuras,
                },
                {
                  key: 'vezes',
                  label: 'Total de vezes',
                  children: venda.total_vezes,
                },
                ...(venda.observacoes
                  ? [
                      {
                        key: 'observacoes',
                        label: 'Observações',
                        span: 'filled' as const,
                        children: (
                          <span className="preserve-lines">
                            {venda.observacoes}
                          </span>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
            <List
              size="small"
              header="Itens da venda"
              dataSource={venda.itens}
              rowKey="id"
              renderItem={(item) => (
                <List.Item>
                  <span>
                    {item.descricao} · {item.quantidade} un.
                  </span>
                  <strong>{money(item.valor_total)}</strong>
                </List.Item>
              )}
            />
          </Card>
          {venda.status === 'cancelada' && (
            <Alert
              type="info"
              showIcon
              title={
                venda.cancelada_em
                  ? `Cancelada em ${dateDisplay(venda.cancelada_em)}`
                  : 'Venda cancelada'
              }
              description={venda.motivo_cancelamento}
            />
          )}
          <Parcelas id={id} />
          <Pagamentos id={id} />
          {venda.status === 'ativa' && (
            <Cancelamento id={id} onCancelled={query.reload} />
          )}
        </>
      )}
    </section>
  )
}
