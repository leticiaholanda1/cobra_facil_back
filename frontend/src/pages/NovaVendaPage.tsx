import { useRef, useState } from 'react'
import {
  App,
  Alert,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  Modal,
  Select,
  Typography,
} from 'antd'
import { ArrowLeft } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { QueryState } from '@/components/QueryState'
import { ClienteSelect } from '@/components/vendas/ClienteSelect'
import type { ClienteOption } from '@/components/vendas/ClienteSelect'
import { useApiQuery } from '@/hooks/useApiQuery'
import { clientesService } from '@/services/clientes'
import { vendasService } from '@/services/vendas'
import { formasPagamento } from '@/types/vendas'
import type { FormaPagamento, VendaInput, VendaPlano } from '@/types/vendas'
import { apiError, validationErrors } from '@/utils/apiError'
import { dateDisplay, money } from '@/utils/format'
import { parseCentavos } from '@/utils/parcelamento'
import {
  fixarDadosSimulados,
  planoConfere,
  prepararVenda,
} from '@/utils/vendaForm'
import type { VendaFields } from '@/utils/vendaForm'

const initialFields: VendaFields = {
  descricao: '',
  valor_total: '',
  valor_entrada: '0,00',
  total_vezes: '1',
  data_venda: '',
  observacoes: '',
}

function Resumo({ plano }: { plano: VendaPlano }) {
  return (
    <>
      <Descriptions
        column={{ xs: 1, sm: 2 }}
        items={[
          { key: 'total', label: 'Total', children: money(plano.valor_total) },
          {
            key: 'entrada',
            label: 'Entrada',
            children: money(plano.valor_entrada),
          },
          {
            key: 'saldo',
            label: 'Saldo a parcelar',
            children: money(plano.valor_financiado),
          },
          {
            key: 'vezes',
            label: 'Total de vezes',
            children: plano.total_vezes,
          },
          {
            key: 'parcelas',
            label: 'Parcelas futuras',
            children: plano.parcelas_futuras,
          },
          ...(plano.observacoes
            ? [
                {
                  key: 'observacoes',
                  label: 'Observações',
                  span: 'filled' as const,
                  children: (
                    <span className="preserve-lines">{plano.observacoes}</span>
                  ),
                },
              ]
            : []),
        ]}
      />
      {plano.parcelas.length > 0 && (
        <ol
          className="sale-schedule"
          aria-label="Vencimentos e valores das parcelas"
        >
          {plano.parcelas.map((parcela) => (
            <li key={parcela.numero}>
              <span>{dateDisplay(parcela.vencimento)}</span>
              <strong>{money(parcela.valor_original)}</strong>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

export function NovaVendaPage() {
  const [params] = useSearchParams()
  return (
    <NovaVendaForm
      key={params.get('cliente') ?? ''}
      clienteId={params.get('cliente')}
    />
  )
}

function NovaVendaForm({ clienteId }: { clienteId: string | null }) {
  const navigate = useNavigate()
  const { message } = App.useApp()
  const [selected, setSelected] = useState<ClienteOption | null>()
  const [fields, setFields] = useState(initialFields)
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [failure, setFailure] = useState('')
  const [simulation, setSimulation] = useState<{
    input: VendaInput
    plano: VendaPlano
  }>()
  const [review, setReview] = useState(false)
  const [simulating, setSimulating] = useState(false)
  const [saving, setSaving] = useState(false)
  const inFlight = useRef(false)
  const keys = useRef(new Map<string, string>())
  const clienteQuery = useApiQuery(`venda-prefill:${clienteId ?? ''}`, () =>
    clienteId && /^[1-9]\d*$/.test(clienteId)
      ? clientesService.get(clienteId)
      : Promise.resolve(undefined),
  )
  const cliente =
    selected === undefined ? clienteQuery.data : (selected ?? undefined)
  const loadingCliente = Boolean(
    clienteId && selected === undefined && clienteQuery.loading,
  )
  const total = parseCentavos(fields.valor_total)
  const entrada = parseCentavos(fields.valor_entrada)
  const aVista = total !== null && total > 0 && total === entrada
  const prefillError =
    clienteId &&
    selected === undefined &&
    (clienteQuery.error ||
      (!clienteQuery.loading && !cliente ? 'Cliente não encontrado.' : ''))

  function change<K extends keyof VendaFields>(
    field: K,
    value: VendaFields[K],
  ) {
    setFields((current) => ({ ...current, [field]: value }))
    setSimulation(undefined)
    setErrors({})
    setFailure('')
  }

  function fieldError(key: string) {
    return {
      validateStatus: errors[key] ? ('error' as const) : undefined,
      help: errors[key]?.join(' '),
    }
  }

  function showError(error: unknown) {
    const invalid = validationErrors(error)
    if (!invalid.length) {
      setFailure(apiError(error))
      return false
    }
    setErrors(
      Object.fromEntries(invalid.map(({ name, errors }) => [name, errors])),
    )
    setFailure(invalid.flatMap(({ errors }) => errors).join(' '))
    return true
  }

  async function simular(abrirRevisao: boolean) {
    if (inFlight.current) return
    if (simulation) {
      if (abrirRevisao) setReview(true)
      return
    }

    const result = prepararVenda(fields, cliente)
    setErrors(result.errors)
    setFailure('')
    if (!result.input) return

    inFlight.current = true
    setSimulating(true)
    try {
      const plano = await vendasService.simulate(result.input)
      setSimulation({ input: fixarDadosSimulados(result.input, plano), plano })
      if (abrirRevisao) setReview(true)
    } catch (error) {
      showError(error)
    } finally {
      inFlight.current = false
      setSimulating(false)
    }
  }

  async function salvar() {
    if (!simulation || !review || inFlight.current) return
    const { input, plano } = simulation
    inFlight.current = true
    setSaving(true)
    setFailure('')
    try {
      const payload = JSON.stringify(input)
      const chave = keys.current.get(payload) ?? crypto.randomUUID()
      keys.current.set(payload, chave)
      const venda = await vendasService.create(input, chave)
      const divergencia = !planoConfere(venda, plano, input)
      if (!divergencia) void message.success('Venda registrada com sucesso.')
      void navigate(`/vendas/${venda.id}`, {
        replace: true,
        state: { divergencia },
      })
    } catch (error) {
      if (showError(error)) {
        setSimulation(undefined)
        setReview(false)
      }
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  return (
    <section className="detail-stack">
      <Link to="/vendas" className="back-link">
        <ArrowLeft size={17} /> Voltar para vendas
      </Link>
      <div className="page-heading">
        <Typography.Title level={1}>Nova venda</Typography.Title>
      </div>
      <Form
        layout="vertical"
        noValidate
        onFinish={() => void simular(true)}
        disabled={saving || simulating}
        className="sale-form"
      >
        <Card title="Dados da venda">
          {failure && !review && (
            <Alert
              className="auth-alert"
              title={failure}
              type="error"
              showIcon
              role="alert"
            />
          )}
          {loadingCliente && <QueryState {...clienteQuery} />}
          {prefillError && (
            <QueryState
              error={prefillError}
              loading={false}
              reload={clienteQuery.reload}
            />
          )}
          <div className="sale-form-grid">
            <Form.Item
              label="Cliente"
              htmlFor="venda-cliente"
              required
              {...fieldError('cliente')}
              extra={<Link to="/clientes">Ir para o cadastro de clientes</Link>}
            >
              <ClienteSelect
                activeOnly
                value={cliente}
                invalid={Boolean(errors.cliente)}
                disabled={saving || simulating || loadingCliente}
                onChange={(value) => {
                  setSelected(value ?? null)
                  setSimulation(undefined)
                  setErrors({})
                  setFailure('')
                }}
              />
            </Form.Item>
            <Form.Item
              label="Data da venda"
              htmlFor="data_venda"
              {...fieldError('data_venda')}
              extra="Se ficar em branco, o servidor registra a data atual."
            >
              <Input
                id="data_venda"
                type="date"
                max="9999-12-31"
                value={fields.data_venda}
                onChange={(event) => change('data_venda', event.target.value)}
              />
            </Form.Item>
            <Form.Item
              className="sale-form-wide"
              label="Descrição da compra"
              htmlFor="descricao"
              required
              {...fieldError('itens')}
            >
              <Input
                id="descricao"
                maxLength={255}
                value={fields.descricao}
                onChange={(event) => change('descricao', event.target.value)}
              />
            </Form.Item>
            <Form.Item
              label="Valor total"
              htmlFor="valor_total"
              required
              {...fieldError('valor_total')}
            >
              <Input
                id="valor_total"
                inputMode="decimal"
                prefix="R$"
                placeholder="0,00"
                value={fields.valor_total}
                onChange={(event) => change('valor_total', event.target.value)}
              />
            </Form.Item>
            <Form.Item
              label="Valor da entrada"
              extra="Obrigatória em vendas a partir de R$ 5.600,00."
              htmlFor="valor_entrada"
              required
              {...fieldError('valor_entrada')}
            >
              <Input
                id="valor_entrada"
                inputMode="decimal"
                prefix="R$"
                value={fields.valor_entrada}
                onChange={(event) =>
                  change('valor_entrada', event.target.value)
                }
              />
            </Form.Item>
            {entrada !== null && entrada > 0 && (
              <Form.Item
                className="sale-form-wide"
                label="Forma de recebimento da entrada"
                htmlFor="forma_entrada"
                required
                {...fieldError('forma_entrada')}
              >
                <Select<FormaPagamento>
                  virtual={false}
                  id="forma_entrada"
                  value={fields.forma_entrada}
                  placeholder="Selecione a forma de recebimento"
                  options={Object.entries(formasPagamento).map(
                    ([value, label]) => ({
                      value: value as FormaPagamento,
                      label,
                    }),
                  )}
                  onChange={(value) => change('forma_entrada', value)}
                />
              </Form.Item>
            )}
            <Form.Item
              label="Quantidade total de vezes"
              htmlFor="total_vezes"
              required={!aVista}
              extra="A entrada conta como uma vez. O limite é de 10 vezes."
              {...fieldError('total_vezes')}
            >
              <Input
                id="total_vezes"
                inputMode="numeric"
                disabled={aVista}
                value={aVista ? '1' : fields.total_vezes}
                onChange={(event) => change('total_vezes', event.target.value)}
              />
            </Form.Item>
            <Form.Item
              className="sale-form-wide"
              label="Observações"
              htmlFor="observacoes"
              {...fieldError('observacoes')}
            >
              <Input.TextArea
                id="observacoes"
                rows={3}
                value={fields.observacoes}
                onChange={(event) => change('observacoes', event.target.value)}
              />
            </Form.Item>
          </div>
        </Card>
        <Card title="Simulação do parcelamento">
          {simulation ? (
            <Resumo plano={simulation.plano} />
          ) : (
            <Typography.Text type="secondary">
              Simule para conferir as parcelas e os vencimentos calculados pelo
              sistema.
            </Typography.Text>
          )}
        </Card>
        <div className="sale-form-actions">
          <Button
            size="large"
            loading={simulating}
            aria-label="Simular parcelamento"
            disabled={loadingCliente || saving || Boolean(simulation)}
            onClick={() => void simular(false)}
          >
            Simular parcelamento
          </Button>
          <Button
            type="primary"
            htmlType="submit"
            size="large"
            disabled={loadingCliente || saving || simulating}
          >
            Revisar venda
          </Button>
        </div>
      </Form>
      <Modal
        title="Confirmar nova venda"
        open={review}
        okText="Confirmar venda"
        okButtonProps={{ 'aria-label': 'Confirmar venda' }}
        cancelText="Voltar ao formulário"
        confirmLoading={saving}
        cancelButtonProps={{ disabled: saving }}
        closable={!saving}
        mask={{ closable: !saving }}
        keyboard={!saving}
        onOk={() => void salvar()}
        onCancel={() => {
          if (!inFlight.current) {
            setReview(false)
            setFailure('')
          }
        }}
      >
        {review && simulation && (
          <>
            {failure && (
              <Alert
                className="auth-alert"
                title={failure}
                type="error"
                showIcon
                role="alert"
              />
            )}
            <Typography.Paragraph>
              <strong>{cliente?.nome}</strong>
              <br />
              {simulation.input.itens[0].descricao}
            </Typography.Paragraph>
            {simulation.input.forma_entrada && (
              <Typography.Paragraph>
                Entrada via {formasPagamento[simulation.input.forma_entrada]}.
              </Typography.Paragraph>
            )}
            <Typography.Paragraph type="secondary">
              Data da venda {dateDisplay(simulation.plano.data_venda)}.
            </Typography.Paragraph>
            <Resumo plano={simulation.plano} />
          </>
        )}
      </Modal>
    </section>
  )
}
