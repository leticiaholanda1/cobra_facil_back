# Cobra Fácil — Frontend

React, Vite, TypeScript estrito, Ant Design (pt-BR), React Router, Axios e Lucide.
A instância atende uma loja. A API Django autoriza usuários ativos com sessão autenticada
e exige CSRF em operações de escrita.

## Executar

Use Node.js 22.12+ (22.x) ou 24+ e npm 10+.

```bash
npm install
npm run dev
```

Frontend em **http://localhost:5173**. Inicie o backend em **http://localhost:8000**.

```bash
cd ../backend
source .venv/bin/activate
DEBUG=True python manage.py runserver localhost:8000
```

Entre com um usuário Django ativo existente. Na instalação inicial, siga o README
da raiz para configurar PostgreSQL e aplicar as migrações. `VITE_API_BASE_URL` é
opcional e assume `http://localhost:8000`. Reinicie Vite após alterar o ambiente.
Use o mesmo hostname em ambas as origens. Em produção, configure HTTPS, origens
explícitas no Django e fallback de rotas para `index.html`.

## Rotas

| Rota            | Acesso      | Conteúdo                                           |
| --------------- | ----------- | -------------------------------------------------- |
| `/login`        | Público     | Login por sessão Django                            |
| `/`             | Autenticado | Início                                             |
| `/clientes`     | Autenticado | Pesquisa, paginação, cadastro e edição             |
| `/clientes/:id` | Autenticado | Cadastro, resumo, histórico e atalho Nova venda    |
| `/vendas`       | Autenticado | Listagem paginada e filtros por cliente e situação |
| `/vendas/nova`  | Autenticado | Cadastro, simulação e confirmação de venda         |
| `/vendas/:id`   | Autenticado | Venda, parcelas, pagamentos e cancelamento         |

Em **Clientes**, a busca consulta nome, CPF e telefone. O resumo financeiro reflete
vendas ativas e pagamentos válidos, conforme apurado no servidor. O histórico inclui
vendas canceladas e oferece links para o detalhamento de vendas. Resumo e históricos
são consultados novamente ao retornar à página do cliente.

## Cadastro de venda

1. Abra **Vendas → Nova venda** ou **Nova venda para este cliente** no detalhe de
   um cliente ativo. O atalho passa `?cliente={id}` e a tela consulta esse cadastro.
2. Selecione um cliente ativo pela pesquisa paginada de clientes. O link de cadastro
   abre a gestão de clientes existente.
3. Informe descrição da compra (até 255 caracteres), valor total positivo, entrada
   de zero até o total e, se houver entrada, sua forma (dinheiro, PIX, cartão,
   transferência ou outro). A data da venda é opcional e, quando omitida, usa a
   data local do Django. Observações gerais também são opcionais.
4. Informe a **Quantidade total de vezes**, até dez. A entrada conta como uma das vezes
   e é obrigatória a partir de R$ 5.600,00. À vista, o total é pago de uma vez,
   com zero parcelas futuras.
5. Use **Simular parcelamento** para ver o plano oficial ou **Revisar venda** para
   simular e abrir a confirmação. Confira cliente, descrição, data efetiva da
   compra, entrada, saldo, total de vezes, parcelas futuras, valores,
   vencimentos e observações.
6. Confirme os dados exibidos. A data calculada na simulação é reaproveitada
   na criação. O frontend bloqueia cliques duplicados e repete o UUID do mesmo
   envio enquanto o formulário estiver aberto. O detalhe mostra o registro
   persistido e avisa se a API retornou valores ou datas diferentes da confirmação.

### Simulação

O Django calcula o plano usado para simular e registrar a venda. A primeira
parcela vence 30 dias corridos após a compra. As restantes avançam mensalmente
com o dia do primeiro vencimento como âncora. O resíduo de centavos fica na
última parcela. O formulário envia um item descritivo de quantidade 1 e preço
unitário igual ao total informado. A entrada é registrada como pagamento na
mesma transação. O detalhe exibe o plano original de vendas históricas,
inclusive aquelas com mais de dez vezes.

### Consulta e cancelamento

A pesquisa por nome encontra clientes e o filtro da venda usa o ID escolhido.
O detalhe apresenta itens, parcelas e pagamentos paginados. A situação da parcela
vem da API. Para vendas canceladas, a interface mostra o cancelamento junto ao
estado financeiro histórico da parcela.

A ação **Cancelar venda** está disponível para vendas ativas sem recebimentos
válidos. O operador confirma a alteração financeira e informa o motivo. O Django
revalida os recebimentos antes de cancelar. Em caso de falha, repetir com o
mesmo motivo é idempotente no backend. Após sucesso, o detalhe e seus históricos
são recarregados. Cancelamento preserva os registros e exige o estorno prévio
dos recebimentos, inclusive da entrada.

## Contratos utilizados

| Método     | Endpoint e parâmetros                                        |
| ---------- | ------------------------------------------------------------ |
| GET        | `/api/auth/me/`, `/api/auth/csrf/`                           |
| POST       | `/api/auth/login/`, `/api/auth/logout/`                      |
| GET        | `/api/clientes/?search=…&page=…&ativo=true`                  |
| POST       | `/api/clientes/`                                             |
| GET, PATCH | `/api/clientes/{id}/`                                        |
| GET        | `/api/clientes/{id}/resumo-financeiro/`                      |
| GET        | `/api/vendas/?cliente=…&status=…&page=…`                     |
| POST       | `/api/vendas/simular/`, `/api/vendas/`                       |
| GET        | `/api/vendas/{id}/`                                          |
| GET        | `/api/vendas/{id}/parcelas/?page=…`                          |
| GET        | `/api/parcelas/?cliente=…&page=…`                            |
| GET        | `/api/pagamentos/?venda=…&page=…` (opcional `status=valido`) |
| POST       | `/api/vendas/{id}/cancelar/` com `{ "motivo": "…" }`         |

Listagens usam `{count, next, previous, results}`, com 25 registros por página.
A API de vendas também aceita `data_inicio` e `data_fim` inclusivos. A tela expõe
os filtros de cliente e situação (`ativa`, `cancelada`). Valores monetários são
strings decimais. Consulte [o contrato financeiro do Django](../backend/docs/financeiro.md).

O Axios envia cookies e CSRF para a origem configurada. A autenticação existente
redireciona para o login quando a sessão expira e usa `/me/` para distinguir HTTP
403 por sessão de acesso negado ou CSRF. Dados financeiros ficam fora do localStorage.

## Verificações

```bash
npm run lint
npm run build
npm run format:check

npm install --prefix /tmp/cobra-browser-check --no-save playwright@1.51.1
/tmp/cobra-browser-check/node_modules/.bin/playwright install chromium
export PLAYWRIGHT_MODULE=/tmp/cobra-browser-check/node_modules/playwright
npm run test:browser
npm run test:clientes
npm run test:vendas
```

Execute os testes de navegador sequencialmente, com a porta **5174** livre.
Os testes de vendas cobrem centavos e vencimentos, validação, paginação e filtros,
conflitos e falhas de rede, idempotência e cancelamento. A verificação responsiva
usa 360, 390, 768, 1024 e 1440 px. As capturas de lista, formulário, detalhe e
modais são salvas em `tests/artifacts/vendas-*-{390,1440}.png`.

Integração com Django, sessão, CSRF e PostgreSQL, usando o banco isolado do runner:

```bash
cd ../backend
PYTHONPATH=../frontend/tests .venv/bin/python manage.py test \
  clientes_django vendas_django --noinput --settings=config.settings_test
.venv/bin/python manage.py test --noinput --settings=config.settings_test
```

## Limitações

- As linhas de venda trazem o ID do cliente. A tela consulta os nomes usando
  os IDs da página atual e mantém o link pelo identificador se a consulta falhar.
- O cadastro representa a compra como um item descritivo. O detalhe lista todos
  os itens existentes, inclusive quando a venda veio de outra interface.
- Em caso de resposta incerta seguida de fechamento ou recarga do formulário,
  consulte a listagem de vendas antes de iniciar outro registro.
- Pagamentos e estornos estão disponíveis em consulta. A Etapa 03.5 cobre o
  recebimento de parcelas. O build mantém o aviso de tamanho do bundle.
