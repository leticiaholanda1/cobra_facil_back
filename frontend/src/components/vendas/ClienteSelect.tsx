import { useEffect, useState } from 'react'
import { Button, Empty, Select, Space, Spin } from 'antd'
import { useApiQuery } from '@/hooks/useApiQuery'
import { clientesService } from '@/services/clientes'
import type { Cliente } from '@/types/clientes'
import { QueryState } from '@/components/QueryState'

export type ClienteOption = Pick<Cliente, 'id' | 'nome' | 'ativo'>

export function ClienteSelect({
  value,
  onChange,
  disabled,
  activeOnly,
  invalid,
}: {
  value?: ClienteOption
  onChange: (value?: ClienteOption) => void
  disabled?: boolean
  activeOnly?: boolean
  invalid?: boolean
}) {
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState({ search: '', page: 1 })
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((current) =>
        current.search === search.trim()
          ? current
          : { search: search.trim(), page: 1 },
      )
    }, 250)
    return () => window.clearTimeout(timer)
  }, [search])

  const query = useApiQuery(
    open
      ? `venda-clientes:${!!activeOnly}:${filters.search}:${filters.page}`
      : 'venda-clientes:fechado',
    () =>
      open
        ? clientesService.list(filters.search, filters.page, activeOnly)
        : Promise.resolve(undefined),
  )
  const searching = query.loading || search.trim() !== filters.search

  return (
    <Select<number, { value: number; label: string; cliente: ClienteOption }>
      id="venda-cliente"
      aria-label="Cliente"
      status={invalid ? 'error' : undefined}
      value={value?.id}
      labelRender={() => value?.nome}
      allowClear
      virtual={false}
      disabled={disabled}
      onOpenChange={setOpen}
      onClear={() => onChange()}
      onSelect={(_id, option) => {
        onChange(option.cliente)
        setSearch('')
      }}
      placeholder="Pesquisar cliente por nome"
      showSearch={{
        searchValue: search,
        onSearch: setSearch,
        filterOption: false,
      }}
      loading={searching}
      options={
        searching
          ? []
          : query.data?.results.map((cliente) => ({
              value: cliente.id,
              label: cliente.ativo ? cliente.nome : `${cliente.nome} (inativo)`,
              cliente,
            }))
      }
      notFoundContent={
        searching ? (
          <Spin size="small" />
        ) : query.error ? (
          <div onMouseDown={(event) => event.preventDefault()}>
            <QueryState {...query} />
          </div>
        ) : (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Nenhum cliente encontrado"
          />
        )
      }
      popupRender={(menu) => (
        <>
          {menu}
          {!searching &&
            query.data &&
            (query.data.next || query.data.previous) && (
              <Space
                wrap
                size="small"
                className="cliente-select-pages"
                onMouseDown={(event) => event.preventDefault()}
              >
                <Button
                  size="small"
                  disabled={!query.data.previous}
                  onClick={() =>
                    setFilters({ ...filters, page: filters.page - 1 })
                  }
                >
                  Anterior
                </Button>
                <Button
                  size="small"
                  disabled={!query.data.next}
                  onClick={() =>
                    setFilters({ ...filters, page: filters.page + 1 })
                  }
                >
                  Próxima
                </Button>
              </Space>
            )}
        </>
      )}
    />
  )
}
