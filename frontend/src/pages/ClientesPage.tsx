import { useState } from 'react'
import {
  Button,
  Card,
  Empty,
  Input,
  Pagination,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd'
import { Eye, Pencil, Plus } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { ClienteFormModal } from '@/components/ClienteFormModal'
import { QueryState } from '@/components/QueryState'
import { useApiQuery } from '@/hooks/useApiQuery'
import { clientesService } from '@/services/clientes'
import type { Cliente } from '@/types/clientes'
import { cpfDisplay, phoneDisplay } from '@/utils/format'

export function ClientesPage() {
  const [params, setParams] = useSearchParams()
  const search = params.get('search') || ''
  const requestedPage = Number(params.get('page'))
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const [editing, setEditing] = useState<Cliente | 'new' | null>(null)
  const query = useApiQuery(`clientes:${search}:${page}`, () =>
    clientesService.list(search, page),
  )
  function actions(cliente: Cliente) {
    return (
      <Space>
        <Link to={`/clientes/${cliente.id}`}>
          <Button
            aria-label={`Visualizar ${cliente.nome}`}
            icon={<Eye size={17} />}
          />
        </Link>
        <Button
          aria-label={`Editar ${cliente.nome}`}
          icon={<Pencil size={17} />}
          onClick={() => setEditing(cliente)}
        />
      </Space>
    )
  }
  function change(search: string, page: number) {
    setParams({ ...(search ? { search } : {}), page: String(page) })
  }
  return (
    <section>
      <div className="page-heading">
        <div>
          <Typography.Title level={1}>Clientes</Typography.Title>
          <Typography.Paragraph type="secondary">
            Cadastros e informações financeiras em um só lugar.
          </Typography.Paragraph>
        </div>
        <Button
          type="primary"
          size="large"
          icon={<Plus size={18} />}
          onClick={() => setEditing('new')}
        >
          Novo cliente
        </Button>
      </div>
      <Card>
        <Input.Search
          key={search}
          className="client-search"
          aria-label="Pesquisar clientes"
          placeholder="Nome, CPF ou telefone"
          defaultValue={search}
          enterButton="Pesquisar"
          allowClear
          onSearch={(value) => change(value.trim(), 1)}
        />
        <p className="search-help">
          Pesquise CPF com dígitos e telefone no formato cadastrado.
        </p>
        <QueryState {...query} />
        {query.data && (
          <>
            <div className="desktop-clients">
              <Table<Cliente>
                rowKey="id"
                dataSource={query.data.results}
                pagination={false}
                locale={{
                  emptyText: <Empty description="Nenhum cliente encontrado" />,
                }}
                columns={[
                  {
                    title: 'Nome',
                    dataIndex: 'nome',
                    render: (nome: string, cliente) => (
                      <Link to={`/clientes/${cliente.id}`}>{nome}</Link>
                    ),
                  },
                  {
                    title: 'CPF',
                    dataIndex: 'cpf',
                    render: (cpf: string | null) => cpfDisplay(cpf, true),
                  },
                  {
                    title: 'Telefone',
                    dataIndex: 'telefone',
                    render: phoneDisplay,
                  },
                  {
                    title: 'WhatsApp',
                    dataIndex: 'whatsapp',
                    render: phoneDisplay,
                  },
                  {
                    title: 'Cadastro',
                    dataIndex: 'ativo',
                    render: (ativo: boolean) => (
                      <Tag color={ativo ? 'blue' : 'default'}>
                        {ativo ? 'Ativo' : 'Inativo'}
                      </Tag>
                    ),
                  },
                  {
                    title: 'Ações',
                    key: 'actions',
                    render: (_, cliente) => actions(cliente),
                  },
                ]}
              />
            </div>
            <div className="mobile-clients">
              {query.data.results.length ? (
                query.data.results.map((cliente) => (
                  <article className="client-card" key={cliente.id}>
                    <div className="client-card-heading">
                      <Link to={`/clientes/${cliente.id}`}>{cliente.nome}</Link>
                      <Tag color={cliente.ativo ? 'blue' : 'default'}>
                        {cliente.ativo ? 'Ativo' : 'Inativo'}
                      </Tag>
                    </div>
                    <p>CPF: {cpfDisplay(cliente.cpf, true)}</p>
                    <p>Telefone: {phoneDisplay(cliente.telefone)}</p>
                    <p>WhatsApp: {phoneDisplay(cliente.whatsapp)}</p>
                    {actions(cliente)}
                  </article>
                ))
              ) : (
                <Empty description="Nenhum cliente encontrado" />
              )}
            </div>
            <div className="pagination-row">
              <Typography.Text type="secondary">
                {query.data.count} cliente(s)
              </Typography.Text>
              <Pagination
                current={page}
                total={query.data.count}
                pageSize={25}
                showSizeChanger={false}
                onChange={(next) => change(search, next)}
              />
            </div>
          </>
        )}
      </Card>
      {editing && (
        <ClienteFormModal
          cliente={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            query.reload()
          }}
        />
      )}
    </section>
  )
}
