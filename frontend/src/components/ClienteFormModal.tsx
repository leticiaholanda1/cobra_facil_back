import { useRef, useState } from 'react'
import { Alert, App, Col, Form, Input, Modal, Row, Switch } from 'antd'
import { clientesService } from '@/services/clientes'
import type { Cliente, ClienteInput } from '@/types/clientes'
import { apiError, validationErrors } from '@/utils/apiError'
import { cpfDisplay, digits, phoneDisplay } from '@/utils/format'

const defaults: ClienteInput = {
  nome: '',
  cpf: null,
  telefone: '',
  whatsapp: '',
  email: '',
  cep: '',
  logradouro: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  estado: '',
  observacoes: '',
  ativo: true,
}
export function ClienteFormModal({
  cliente,
  onClose,
  onSaved,
}: {
  cliente?: Cliente
  onClose: () => void
  onSaved: (cliente: Cliente) => void
}) {
  const [form] = Form.useForm<ClienteInput>()
  const { message } = App.useApp()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const submitting = useRef(false)
  async function save(values: ClienteInput) {
    if (submitting.current) return
    submitting.current = true
    setSaving(true)
    setError(undefined)
    try {
      const saved = await clientesService.save(
        {
          ...values,
          nome: values.nome.trim(),
          cpf: values.cpf ? digits(values.cpf) : null,
          telefone: digits(values.telefone),
          whatsapp: digits(values.whatsapp || ''),
          cep: digits(values.cep || ''),
          estado: (values.estado || '').trim().toUpperCase(),
        },
        cliente?.id,
      )
      void message.success(
        cliente
          ? 'Cliente atualizado com sucesso.'
          : 'Cliente cadastrado com sucesso.',
      )
      onSaved(saved)
    } catch (failure) {
      const fields = validationErrors(failure)
      const known = fields.filter(
        (field): field is { name: keyof ClienteInput; errors: string[] } =>
          Object.hasOwn(defaults, field.name),
      )
      form.setFields(known)
      setError(
        fields.length
          ? [
              'Confira os campos indicados.',
              ...fields
                .filter((field) => !(field.name in defaults))
                .flatMap((field) => field.errors),
            ].join(' ')
          : apiError(failure),
      )
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }
  const phoneBlur = (name: 'telefone' | 'whatsapp') => {
    const value = form.getFieldValue(name) as string | undefined
    if (value) form.setFieldValue(name, phoneDisplay(value))
  }
  return (
    <Modal
      open
      title={cliente ? 'Editar cliente' : 'Novo cliente'}
      width={760}
      onCancel={onClose}
      closable={!saving}
      maskClosable={!saving}
      keyboard={!saving}
      cancelButtonProps={{ disabled: saving }}
      okText="Salvar cliente"
      cancelText="Cancelar"
      confirmLoading={saving}
      onOk={() => form.submit()}
    >
      {error && (
        <Alert
          className="auth-alert"
          title={error}
          type="error"
          role="alert"
          showIcon
        />
      )}
      <Form<ClienteInput>
        form={form}
        layout="vertical"
        initialValues={cliente || defaults}
        disabled={saving}
        onFinish={(values) => {
          void save(values)
        }}
        scrollToFirstError
      >
        <Row gutter={16}>
          <Col span={24}>
            <Form.Item
              name="nome"
              label="Nome"
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: 'Informe o nome do cliente.',
                },
              ]}
            >
              <Input maxLength={200} autoComplete="name" />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="cpf" label="CPF (opcional)">
              <Input
                inputMode="numeric"
                maxLength={14}
                placeholder="000.000.000-00"
                onBlur={() => {
                  const value = form.getFieldValue('cpf') as string | null
                  if (value && digits(value).length === 11)
                    form.setFieldValue('cpf', cpfDisplay(value))
                }}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="telefone"
              label="Telefone"
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: 'Informe o telefone com DDD.',
                },
              ]}
            >
              <Input
                type="tel"
                autoComplete="tel"
                maxLength={20}
                placeholder="(00) 00000-0000"
                onBlur={() => phoneBlur('telefone')}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="whatsapp" label="WhatsApp">
              <Input
                type="tel"
                maxLength={20}
                placeholder="(00) 00000-0000"
                onBlur={() => phoneBlur('whatsapp')}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="email"
              label="E-mail"
              rules={[{ type: 'email', message: 'Informe um e-mail válido.' }]}
            >
              <Input type="email" autoComplete="email" maxLength={254} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item name="cep" label="CEP">
              <Input
                inputMode="numeric"
                autoComplete="postal-code"
                maxLength={9}
                placeholder="00000-000"
                onBlur={() => {
                  const value = digits(
                    (form.getFieldValue('cep') as string) || '',
                  )
                  if (value.length === 8)
                    form.setFieldValue(
                      'cep',
                      value.replace(/(\d{5})(\d{3})/, '$1-$2'),
                    )
                }}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={16}>
            <Form.Item name="logradouro" label="Logradouro">
              <Input autoComplete="address-line1" maxLength={255} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item name="numero" label="Número">
              <Input maxLength={20} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={16}>
            <Form.Item name="complemento" label="Complemento">
              <Input maxLength={255} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={10}>
            <Form.Item name="bairro" label="Bairro">
              <Input maxLength={100} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={10}>
            <Form.Item name="cidade" label="Cidade">
              <Input autoComplete="address-level2" maxLength={100} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={4}>
            <Form.Item name="estado" label="UF">
              <Input autoComplete="address-level1" maxLength={2} />
            </Form.Item>
          </Col>
          <Col span={24}>
            <Form.Item name="observacoes" label="Observações">
              <Input.TextArea rows={3} />
            </Form.Item>
          </Col>
          <Col span={24}>
            <Form.Item
              name="ativo"
              label="Cadastro ativo"
              valuePropName="checked"
            >
              <Switch />
            </Form.Item>
          </Col>
        </Row>
      </Form>
    </Modal>
  )
}
