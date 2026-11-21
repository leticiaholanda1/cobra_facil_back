import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, Card, Descriptions, Tag, Typography } from 'antd'
import { ArrowLeft, Pencil, Plus } from 'lucide-react'
import { QueryState } from '@/components/QueryState'
import { ClienteFormModal } from '@/components/ClienteFormModal'
import { ClienteHistory } from '@/components/ClienteHistory'
import { useApiQuery } from '@/hooks/useApiQuery'
import { clientesService } from '@/services/clientes'
import { cpfDisplay, dateDisplay, money, phoneDisplay } from '@/utils/format'

function FinancialSummary({ id }: { id: string }) {
  const query = useApiQuery(`resumo:${id}`, () => clientesService.summary(id))
  const summary = query.data
  return (
    <Card title="Resumo financeiro">
      <QueryState {...query} />
      {summary && (
        <>
          <Typography.Paragraph type="secondary">
            Valores de vendas ativas, conforme apurado pelo servidor.
          </Typography.Paragraph>
          <div className="financial-grid">
            {[
              ['Total comprado', money(summary.total_compras)],
              [
                'Total efetivamente pago',
                money(summary.total_efetivamente_pago),
              ],
              ['Saldo devedor', money(summary.saldo_devedor)],
              ['Entradas recebidas', money(summary.total_entradas_recebidas)],
              ['Pago em parcelas', money(summary.total_pago_parcelas)],
              [
                'Saldo de entrada estornada',
                money(summary.saldo_entrada_estornada),
              ],
              ['Parcelas pendentes / parciais', summary.parcelas_pendentes],
              ['Parcelas vencidas', summary.parcelas_vencidas],
              ['Parcelas quitadas', summary.parcelas_quitadas],
            ].map(([label, value]) => (
              <div className="financial-item" key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
        </>
      )}
    </Card>
  )
}
export function ClienteDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const query = useApiQuery(`cliente:${id}`, () => clientesService.get(id))
  const [editing, setEditing] = useState(false)
  const cliente = query.data
  return (
    <section className="detail-stack">
      <Link to="/clientes" className="back-link">
        <ArrowLeft size={17} />
        Voltar para clientes
      </Link>
      <QueryState {...query} />
      {cliente && (
        <>
          <div className="page-heading">
            <div>
              <Typography.Title level={1}>{cliente.nome}</Typography.Title>
              <Tag color={cliente.ativo ? 'blue' : 'default'}>
                {cliente.ativo ? 'Cadastro ativo' : 'Cadastro inativo'}
              </Tag>
            </div>
            <div className="sale-form-actions">
              {cliente.ativo && (
                <Button
                  type="primary"
                  size="large"
                  icon={<Plus size={17} />}
                  onClick={() =>
                    void navigate(`/vendas/nova?cliente=${cliente.id}`)
                  }
                >
                  Nova venda para este cliente
                </Button>
              )}
              <Button
                size="large"
                icon={<Pencil size={17} />}
                onClick={() => setEditing(true)}
              >
                Editar cliente
              </Button>
            </div>
          </div>
          <Card title="Dados cadastrais">
            <Descriptions
              column={{ xs: 1, sm: 2, lg: 3 }}
              items={[
                { key: 'cpf', label: 'CPF', children: cpfDisplay(cliente.cpf) },
                {
                  key: 'telefone',
                  label: 'Telefone',
                  children: phoneDisplay(cliente.telefone),
                },
                {
                  key: 'whatsapp',
                  label: 'WhatsApp',
                  children: phoneDisplay(cliente.whatsapp),
                },
                {
                  key: 'email',
                  label: 'E-mail',
                  children: cliente.email || 'Não informado',
                },
                {
                  key: 'endereco',
                  label: 'Endereço',
                  span: 2,
                  children:
                    [
                      cliente.logradouro,
                      cliente.numero,
                      cliente.complemento,
                      cliente.bairro,
                      [cliente.cidade, cliente.estado]
                        .filter(Boolean)
                        .join(' / '),
                      cliente.cep.replace(/(\d{5})(\d{3})/, '$1-$2'),
                    ]
                      .filter(Boolean)
                      .join(', ') || 'Não informado',
                },
                {
                  key: 'observacoes',
                  label: 'Observações',
                  span: 3,
                  children: (
                    <span className="preserve-lines">
                      {cliente.observacoes || 'Nenhuma observação'}
                    </span>
                  ),
                },
                {
                  key: 'criado',
                  label: 'Cadastrado em',
                  children: dateDisplay(cliente.criado_em),
                },
                {
                  key: 'atualizado',
                  label: 'Atualizado em',
                  children: dateDisplay(cliente.atualizado_em),
                },
              ]}
            />
          </Card>
          <FinancialSummary key={`summary:${id}`} id={id} />
          <ClienteHistory key={`history:${id}`} id={id} />
          {editing && (
            <ClienteFormModal
              cliente={cliente}
              onClose={() => setEditing(false)}
              onSaved={() => {
                setEditing(false)
                query.reload()
              }}
            />
          )}
        </>
      )}
    </section>
  )
}
