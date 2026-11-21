# Autenticação por sessão — tarefa 03.2

## Arquitetura e limites

Reutiliza `auth.User`, `authenticate`, `login`, `logout`, sessões no PostgreSQL,
`SessionAuthentication` e `IsAuthenticated` existentes. Sem JWT, cadastro público,
novo modelo de usuário ou armazenamento de credenciais no navegador. A resposta de
usuário contém apenas `id` e `username`. Usuários inativos não entram e perdem o
acesso a sessões existentes. Respostas de autenticação usam `Cache-Control: no-store`.

**Restrição de implantação: uma única loja por base/instância.** `Cliente` não tem
loja/proprietário; vendas e pagamentos registram o responsável como auditoria, sem
limitar a leitura por usuário. Qualquer usuário ativo autenticado acessa a mesma base
financeira. Autenticação não resolve essa lacuna. Não cadastrar lojas independentes
nesta base nem disponibilizar como multiloja. A próxima etapa deve definir o modelo
de estabelecimentos, vínculos de usuários e autorização de leitura/escrita/objetos,
inclusive serviços e ações financeiras, com testes de acesso cruzado. Não se deve
filtrar simplesmente pelo responsável: funcionários da mesma loja precisam
compartilhar os registros. Regras financeiras e migrations foram preservadas.

## Ambiente local

Mantenha as credenciais existentes. Consulte `backend/.env.example` para os nomes
das variáveis; nenhum segredo é necessário no frontend. Inicie o PostgreSQL conforme
`infra/compose.yaml` (porta local 5433). Dentro de `backend`:

```bash
source .venv/bin/activate
# Instalação inicial, se necessário:
pip install -r requirements.txt
# Aplicar migrations pendentes somente após conferir o banco configurado:
python manage.py migrate
python manage.py createsuperuser
DEBUG=True python manage.py runserver localhost:8000
```

`createsuperuser` solicita credenciais interativamente; não coloque senhas no Git.
Também é possível utilizar qualquer usuário ativo já existente, sem exigir acesso
administrativo para entrar na SPA. A implementação não cria usuários no banco real.

Em outro terminal:

```bash
cd ~/cobra_facil/frontend
npm install
npm run dev
```

Abra `http://localhost:5173`. O fallback e `.env.example` do frontend usam
`VITE_API_BASE_URL=http://localhost:8000`. Se configurar `.env`, reinicie o Vite.
Para usar `127.0.0.1`, use esse hostname nos dois servidores e na variável da API.
Não misture `localhost` e `127.0.0.1`: cookies são associados ao hostname.

## Endpoints e fluxo

| Método | Rota | Resultado |
|---|---|---|
| GET | `/api/auth/csrf/` | Cookie CSRF e JSON `{csrfToken}` |
| POST | `/api/auth/login/` | JSON `{username,password}`; retorna `{user,csrfToken}` e cookie de sessão |
| GET | `/api/auth/me/` | `{user}` ou 401 com `{detail}` |
| POST | `/api/auth/logout/` | Invalida a sessão; 200 mesmo se já expirada |

POSTs exigem cookie CSRF e cabeçalho `X-CSRFToken`, inclusive login e logout
anônimos. Login rotaciona o segredo CSRF; não reutilize o token anterior. Credenciais
inválidas, usuário inexistente e inativo retornam a mesma mensagem e status 401.
Payload inválido retorna 400; falha CSRF retorna 403 e mensagem JSON genérica.

O frontend consulta `/me/` uma vez ao iniciar (inclusive com React StrictMode),
mostra carregamento e oferece nova tentativa em falhas de comunicação. `/` é
protegida e `/login` redireciona usuários autenticados à página inicial existente.
Antes de login/logout obtém CSRF atualizado. O Axios envia cookies e cabeçalho CSRF
somente para a origem configurada. A sessão é mantida pelo cookie HttpOnly do Django.
Falha de logout conserva o estado local e permite nova tentativa. Em erros 403 das
APIs financeiras, consulta `/me/` antes de distinguir sessão expirada de falta de
permissão/CSRF. Não há polling ou repetição automática de operações financeiras.

## Configuração

- `DEBUG=True`: cookies HTTP locais, origens padrão `http://localhost:5173` e
  `http://127.0.0.1:5173` para CORS e CSRF.
- `DEBUG=False`: HTTPS obrigatório, cookies Secure; nenhuma origem CORS confiada
  por padrão. Defina `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS` e
  `CSRF_TRUSTED_ORIGINS` com listas separadas por vírgula e origens HTTPS explícitas.
- `CORS_ALLOW_CREDENTIALS=True`; sem wildcard. Cookie de sessão HttpOnly; ambos
  cookies com SameSite=Lax e escopo de host. CSRF é legível pelo Axios e também
  fornecido em resposta, sem persistência no localStorage.
- `SECRET_KEY`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`: preservados.
- Hospedagem em produção deve manter frontend e API no mesmo site (idealmente mesma
  origem), configurar TLS e fallback SPA. Domínios de sites diferentes exigem outra
  política de cookies, não coberta por esta configuração.
- Não foi configurado cabeçalho de proxy confiável: configure-o apenas após definir
  o proxy e garantir que ele remova cabeçalhos forjados.

## Testes

```bash
# PostgreSQL: Django cria e remove somente o banco isolado test_<DB_NAME>.
# O usuário do banco deve poder criar bancos de testes.
python manage.py test --noinput --settings=config.settings_test
python manage.py check
python manage.py makemigrations --check --dry-run
```

`settings_test` mantém PostgreSQL e desabilita HTTPS apenas para transporte dos
testes. Não use esse módulo em produção. A suíte cobre credenciais válidas,
inválidas e inativas, payloads inválidos, sessão persistente e revogada, logout
idempotente, CSRF ausente/incorreto/rotacionado, origem não confiável, CORS e
proteções existentes. Testes financeiros anteriores continuam incluídos.

Teste opcional integrado em Chromium, usando usuário e banco temporários de testes:

```bash
# Com Playwright e Chromium disponíveis (veja frontend/README.md):
COBRA_BROWSER_TEST=1 python manage.py test apps.autenticacao --noinput --settings=config.settings_test
```

O teste inicia um servidor Django temporário e Vite na porta 5174 e confirma login,
CSRF, persistência após atualização, redirecionamento e logout reais. Sem essa opção,
o caso de navegador é explicitamente ignorado. Não modifica o banco da aplicação.

## Conferência manual

1. Sem sessão, abra `/`: deve ir a `/login`.
2. Envie o formulário vazio; confira campos obrigatórios e navegação com Tab/Enter.
3. Tente senha inválida e depois um usuário ativo com senha correta.
4. Confirme a página inicial original e o nome do usuário. Atualize: permanece nela.
5. Acesse `/login` autenticado: volta a `/`.
6. Clique **Sair**: volta a `/login`; `/api/auth/me/` passa a responder 401.
7. Confira em celular e com servidor indisponível: mensagens e nova tentativa.

Pendências de produção: isolamento por loja e perfis, política de duração/renovação
de sessão, limitação de tentativas de login no servidor/proxy, revisão de implantação
HTTPS e monitoramento. Não há alegação de prontidão multiloja nesta entrega.

## Resultado da validação desta entrega

Em 07/11/2026:

- Suíte completa com `COBRA_BROWSER_TEST=1`: **106 testes aprovados** em PostgreSQL
  isolado, incluindo navegador real, 93 testes anteriores e 13 novos testes.
- Testes de navegador com respostas controladas: aprovados para login, validações,
  rede, sessão, logout, expiração, recuperação e cinco tamanhos de viewport.
- `npm run lint`, `npm run build` e `npm run format:check`: aprovados no frontend
  aplicado ao projeto. Aviso de bundle: aproximadamente 816 kB / 268 kB gzip.
- `manage.py check`: sem problemas; `makemigrations --check --dry-run`: sem mudanças
  de modelos. A verificação de histórico de migrations dentro do sandbox avisou
  sobre indisponibilidade de conexão; a suíte completa com acesso local ao
  PostgreSQL foi executada com sucesso.
- `.env`, credenciais existentes, regras e migrations financeiras preservados.
  Sem commit ou push. O frontend já continha arquivos não rastreados antes da tarefa.

Arquivos criados no backend: `apps/autenticacao/{__init__,views,urls,tests,test_browser}.py`,
`config/settings_test.py`, `docs/autenticacao.md`. Alterados: `config/settings.py`,
`config/urls.py`, `.env.example`, `docs/financeiro.md`.

Arquivos criados no frontend: `src/auth/AuthGate.tsx`, `src/auth/useAuth.ts`,
`src/services/auth.ts`, `src/pages/LoginPage.tsx`, `tests/auth.browser.mjs`.
Alterados: `src/config/env.ts`, `src/pages/SetupPage.tsx`, `src/routes/index.tsx`,
`src/styles/global.css`, `.env.example`, `package.json`, `README.md`.
