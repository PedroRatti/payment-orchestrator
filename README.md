# Payment Orchestrator

API back-end para criação, consulta e listagem de pagamentos com cartão, integrada ao ambiente de teste da Stripe.

O projeto foi desenvolvido como parte de um desafio técnico para demonstrar organização de código, integração com serviços externos, persistência, validação, idempotência, observabilidade e documentação de APIs.

## Quick Start para avaliadores

Este roteiro inicia a API e o PostgreSQL inteiramente em containers. Não é
necessário instalar Node.js ou npm para seguir a opção recomendada com Docker.

### 1. Pré-requisitos

Para executar com Docker Compose:

- Git;
- Docker Engine ou Docker Desktop com Docker Compose;
- uma conta Stripe com acesso ao **test mode**.

Para executar diretamente na máquina, sem colocar a API em um container:

- Git;
- Node.js 24 ou superior e npm;
- PostgreSQL acessível pela aplicação.
- uma conta Stripe com acesso ao **test mode**.

Para receber webhooks localmente:

- Stripe CLI instalada e autenticada com `stripe login`.

### 2. Clone e configure o ambiente

```bash
git clone https://github.com/PedroRatti/payment-orchestrator
cd payment-orchestrator
```

Crie o arquivo `.env` no Linux ou macOS:

```bash
cp .env.example .env
```

No PowerShell:

```powershell
Copy-Item .env.example .env
```

Gere uma API key aleatória. No Linux ou macOS:

```bash
openssl rand -hex 32
```

No PowerShell:

```powershell
[Convert]::ToHexString(
  [Security.Cryptography.RandomNumberGenerator]::GetBytes(32)
).ToLower()
```

No Dashboard da Stripe, ative o **test mode**, abra a área de chaves da API e
copie a chave secreta iniciada por `sk_test_`. Nunca use uma chave `sk_live_`
neste projeto.

Edite o `.env` e preencha os valores sem aspas:

```dotenv
API_KEY=cole-a-api-key-gerada-aqui
STRIPE_SECRET_KEY=sk_test_copie-a-chave-da-stripe-aqui
STRIPE_WEBHOOK_SECRET=whsec_copie-o-segredo-do-listener-aqui
```

O `API_KEY` deve ter pelo menos 32 caracteres. Não versione o `.env` nem copie
credenciais reais para código, logs, issues ou commits.

Para obter `STRIPE_WEBHOOK_SECRET`, execute primeiro, em outro terminal, e
mantenha o processo aberto:

```bash
stripe login
stripe listen --forward-to http://localhost:3000/webhooks/stripe
```

Copie o segredo `whsec_...` exibido pela CLI para o `.env`. O listener pode ser
iniciado antes da API; depois que os containers subirem, ele encaminhará os
eventos para a rota local. Esse passo deve ocorrer antes do Compose porque a API
valida o segredo de webhook durante a inicialização.

### 3. Inicie e verifique a aplicação

```bash
docker compose up --build -d
docker compose ps
```

O container da API aguarda o PostgreSQL ficar saudável e executa
`prisma migrate deploy` antes de iniciar o servidor. Não é necessário executar
migrations ou comandos Node.js no host.

Verifique o health check:

```bash
curl http://localhost:3000/health
```

No PowerShell:

```powershell
Invoke-RestMethod http://localhost:3000/health
```

A resposta esperada é `{"status":"ok"}`. Se a API não ficar saudável, consulte
os logs com `docker compose logs api`.

### 4. Faça o primeiro pagamento pelo Swagger

Abra [http://localhost:3000/docs/](http://localhost:3000/docs/), clique em
**Authorize** e informe somente o valor de `API_KEY` configurado no `.env`.
Depois, abra `POST /payments`, clique em **Try it out** e use uma chave UUID no
header `Idempotency-Key`, por exemplo:

```text
0ac9af1e-d972-4db1-a508-3c33d46faf17
```

Payload válido para test mode:

```json
{
  "amountInCents": 3990,
  "reference": "quick-start-order-001",
  "paymentMethodId": "pm_card_visa"
}
```

Envie a requisição. O retorno esperado é `201 Created`. Para criar outra
intenção, use uma nova chave UUID; repetir a mesma chave e o mesmo payload
recupera o pagamento existente.

### 5. Execute a coleção Postman

Importe os dois arquivos do diretório [`postman/`](postman/), selecione o
ambiente **Payment Orchestrator - Local** e preencha `api_key` com o valor de
`API_KEY`. A coleção pode ser executada na ordem apresentada pelo Collection
Runner; seus scripts geram dados e preservam as variáveis necessárias aos
replays, conflitos e consultas.

### 6. Encerre os serviços

```bash
docker compose down
```

Esse comando preserva o volume do PostgreSQL. Use `docker compose down --volumes`
somente quando também quiser apagar os dados locais. Encerre o `stripe listen`
com `Ctrl+C` no terminal em que ele estiver executando.

## Funcionalidades

- Criação de pagamentos com cartão.
- Integração com Stripe PaymentIntents em test mode.
- Consulta de pagamentos pelo identificador.
- Histórico paginado de pagamentos.
- Filtros por status, referência e período.
- Idempotência obrigatória na criação.
- Autenticação por API key nas operações de pagamentos.
- Recebimento de webhooks assinados da Stripe.
- Sincronização assíncrona do estado dos pagamentos.
- Persistência no PostgreSQL.
- Controle dos estados do pagamento.
- Tratamento centralizado de erros.
- Logs estruturados com correlação de requisições.
- Containerização da API e do banco de dados.
- Documentação OpenAPI com Swagger UI.
- Testes unitários e de integração.
- Pipeline de integração contínua com GitHub Actions.

## Tecnologias

- Node.js 24
- TypeScript
- Express 5
- Stripe SDK
- Prisma ORM
- PostgreSQL
- Docker Compose
- Pino
- Vitest
- Swagger UI
- ESLint
- Prettier

## Arquitetura

O projeto utiliza princípios de Clean Architecture, separando regras de negócio, casos de uso, contratos e detalhes externos.

```text
src/
├── domain/
│   ├── entities/
│   ├── enums/
│   └── errors/
├── application/
│   ├── errors/
│   ├── ports/
│   └── use-cases/
├── infrastructure/
│   ├── database/
│   ├── gateways/
│   │   └── stripe/
│   └── logging/
├── presentation/
│   └── http/
│       ├── controllers/
│       ├── docs/
│       ├── middlewares/
│       └── routes/
└── main/
```

### Responsabilidades

- `domain`: entidades, estados e regras de negócio.
- `application`: casos de uso e portas da aplicação.
- `infrastructure`: Prisma, PostgreSQL, Stripe e logging.
- `presentation`: controllers, rotas, validação HTTP e OpenAPI.
- `main`: composição e inicialização das dependências.

As camadas internas não dependem diretamente do SDK da Stripe ou do Prisma. A integração externa fica atrás das portas `PaymentGateway` e `PaymentWebhookVerifier`, e a persistência fica atrás das portas de repositório.

## Fluxo de criação

```text
POST /payments
    → CreatePaymentController
    → CreatePaymentUseCase
    → PrismaPaymentRepository
    → StripePaymentGateway
    → Stripe PaymentIntent
    → atualização do pagamento
    → resposta HTTP
```

O pagamento é persistido inicialmente como `pending`. Em seguida, a aplicação cria e confirma um PaymentIntent na Stripe.

O resultado do PaymentIntent é convertido para um dos estados da aplicação:

- `pending`
- `approved`
- `declined`
- `failed`

O MVP suporta pagamentos com cartão em BRL no ambiente de teste da Stripe.

## Fluxo do webhook

```text
POST /webhooks/stripe
    → corpo bruto da requisição
    → validação de Stripe-Signature
    → StripeWebhookVerifier
    → ProcessPaymentWebhookUseCase
    → PrismaPaymentRepository
    → atualização do pagamento
    → resposta HTTP
```

Eventos processados:

- `payment_intent.succeeded`;
- `payment_intent.processing`;
- `payment_intent.payment_failed`;
- `payment_intent.canceled`.

Mapeamento dos eventos:

| Evento da Stripe                | Estado local |
| ------------------------------- | ------------ |
| `payment_intent.succeeded`      | `approved`   |
| `payment_intent.processing`     | `pending`    |
| `payment_intent.payment_failed` | `declined`   |
| `payment_intent.canceled`       | `failed`     |

O pagamento é localizado pelo `providerPaymentId`.

Somente pagamentos em estado `pending` podem ser atualizados. Eventos repetidos ou incompatíveis com um estado terminal retornam sucesso sem alterar o registro.

Eventos assinados de tipos não utilizados também retornam sucesso sem alterar pagamentos.

Quando o PaymentIntent não corresponde a um pagamento local, a requisição é reconhecida sem exposição de informações internas.

## Segurança dos dados de cartão

A API não recebe:

- número do cartão;
- data de validade;
- código de segurança;
- nome impresso no cartão.

O endpoint recebe somente um identificador de PaymentMethod criado pela Stripe, como:

```text
pm_card_visa
```

Em uma aplicação com front-end, o PaymentMethod seria criado com Stripe.js ou Stripe Elements. Neste desafio exclusivamente back-end, os identificadores fornecidos pela Stripe são usados para demonstrar o fluxo em test mode.

A chave secreta da Stripe e o segredo de assinatura do webhook são usados somente no servidor e nunca devem ser enviados ao cliente, registrados nos logs ou versionados.

## Autenticação da API

As operações de criação, consulta e listagem de pagamentos exigem uma API key estática no header `Authorization`:

```http
Authorization: Bearer your-api-key
```

A chave é configurada pela variável `API_KEY` e deve conter pelo menos 32 caracteres. Use um valor aleatório e mantenha-o somente no `.env` local.

As seguintes rotas permanecem públicas:

- `GET /health`;
- `GET /docs/`;
- `POST /webhooks/stripe`.

O webhook utiliza sua própria autenticação por assinatura da Stripe e não deve receber a API key.

## Pré-requisitos

Antes de iniciar, instale:

- Node.js 24 ou superior;
- npm;
- Docker com Docker Compose;
- Git;
- uma conta Stripe com acesso às chaves de teste;
- Stripe CLI para testar webhooks localmente.

A versão esperada do Node está definida no arquivo `.nvmrc`.

Se estiver utilizando um gerenciador de versões compatível:

```bash
nvm use
```

## Instalação

Clone o repositório:

```bash
git clone https://github.com/PedroRatti/payment-orchestrator
cd payment-orchestrator
```

Instale as dependências:

```bash
npm ci
```

## Configuração da Stripe

No Dashboard da Stripe, ative o ambiente de teste e copie a chave secreta que começa com:

```text
sk_test_
```

Nunca utilize uma chave `sk_live_` neste projeto de demonstração.

A chave deve ser configurada somente no arquivo `.env` local:

```dotenv
STRIPE_SECRET_KEY=sk_test_your_key_here
```

Para testar webhooks localmente, a Stripe CLI fornecerá um segredo iniciado por:

```text
whsec_
```

Configure esse valor somente no `.env` local:

```dotenv
STRIPE_WEBHOOK_SECRET=whsec_your_local_secret
```

O arquivo `.env` é ignorado pelo Git.

Não coloque chaves ou segredos reais no `.env.example`, README, código-fonte, logs, issues ou commits.

## Variáveis de ambiente

Crie o `.env` a partir do exemplo.

Linux ou macOS:

```bash
cp .env.example .env
```

PowerShell:

```powershell
Copy-Item .env.example .env
```

Variáveis disponíveis:

| Variável                | Descrição                                | Exemplo                                                                            |
| ----------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------- |
| `PORT`                  | Porta HTTP publicada no host             | `3000`                                                                             |
| `LOG_LEVEL`             | Nível mínimo dos logs                    | `info`                                                                             |
| `POSTGRES_DB`           | Nome do banco PostgreSQL                 | `payment_orchestrator`                                                             |
| `POSTGRES_USER`         | Usuário do PostgreSQL                    | `postgres`                                                                         |
| `POSTGRES_PASSWORD`     | Senha do PostgreSQL local                | `postgres`                                                                         |
| `POSTGRES_PORT`         | Porta local do PostgreSQL                | `5432`                                                                             |
| `DATABASE_URL`          | URL utilizada pelo Prisma fora do Docker | `postgresql://postgres:postgres@localhost:5432/payment_orchestrator?schema=public` |
| `API_KEY`               | Chave estática de acesso à API           | valor aleatório com pelo menos 32 caracteres                                       |
| `STRIPE_SECRET_KEY`     | Chave secreta do ambiente de teste       | `sk_test_...`                                                                      |
| `STRIPE_WEBHOOK_SECRET` | Segredo de assinatura do webhook         | `whsec_...`                                                                        |

O `.env.example` mantém os valores secretos vazios.

## Docker Compose

O Docker Compose executa a API e o PostgreSQL em containers integrados.

Construa a imagem e inicie os serviços:

```bash
docker compose up --build -d
```

`API_KEY`, `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET` são encaminhados como variáveis de ambiente. Nenhuma credencial é incorporada à imagem.

Confira o estado dos containers:

```bash
docker compose ps
```

A API aguarda o PostgreSQL ficar saudável. Antes de iniciar o servidor, o container executa:

```bash
prisma migrate deploy
```

Se uma migration falhar, o servidor não é iniciado.

Por padrão:

```text
API:        http://localhost:3000
Swagger UI: http://localhost:3000/docs/
PostgreSQL: localhost:5432
```

Verifique a API:

```bash
curl http://localhost:3000/health
```

PowerShell:

```powershell
Invoke-RestMethod http://localhost:3000/health
```

Acompanhe os logs:

```bash
docker compose logs -f api
```

Encerre os serviços:

```bash
docker compose down
```

O volume do PostgreSQL é preservado. Para apagar também os dados locais:

```bash
docker compose down --volumes
```

Use `--volumes` somente quando quiser remover os dados do banco.

## Execução local

Para executar a API diretamente com Node.js, inicie somente o PostgreSQL:

```bash
docker compose up -d postgres
```

Gere o Prisma Client:

```bash
npm run prisma:generate
```

Aplique as migrations de desenvolvimento:

```bash
npm run db:migrate
```

Confira as migrations:

```bash
npm run db:status
```

Inicie a API:

```bash
npm run dev
```

A API ficará disponível em:

```text
http://localhost:3000
```

As variáveis `DATABASE_URL`, `API_KEY`, `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET` devem estar configuradas.

Nenhuma migration adicional é necessária para o webhook. O campo `provider_payment_id` existente é único e permite localizar o pagamento pelo PaymentIntent.

## Endpoints

| Método | Rota               | Autenticação      | Descrição                                |
| ------ | ------------------ | ----------------- | ---------------------------------------- |
| `GET`  | `/health`          | Pública           | Verifica a disponibilidade da aplicação  |
| `GET`  | `/payments`        | Bearer API key    | Lista o histórico de pagamentos          |
| `POST` | `/payments`        | Bearer API key    | Cria um pagamento com cartão             |
| `GET`  | `/payments/:id`    | Bearer API key    | Consulta um pagamento pelo identificador |
| `POST` | `/webhooks/stripe` | Assinatura Stripe | Recebe eventos assinados da Stripe       |
| `GET`  | `/docs/`           | Pública           | Exibe o Swagger UI                       |

### Testar a autenticação no Postman

Para chamar uma rota de pagamentos:

1. abra a aba **Authorization** da requisição;
2. selecione o tipo **Bearer Token**;
3. informe o mesmo valor configurado em `API_KEY`;
4. envie a requisição.

Uma chave ausente, inválida ou enviada em outro formato retorna `401 Unauthorized`.

### Coleção Postman

O diretório [`postman/`](postman/) contém os arquivos prontos para importação:

- `payment-orchestrator.postman_collection.json`: coleção Postman v2.1;
- `payment-orchestrator.postman_environment.json`: ambiente local sem
  credenciais ou segredos.

No Postman, use **Import** para carregar os dois arquivos, selecione o ambiente
**Payment Orchestrator - Local** e configure somente `api_key` com o mesmo valor
de `API_KEY` usado pela aplicação. O valor padrão de `base_url` é
`http://localhost:3000` e pode ser alterado no ambiente quando necessário.

Para validar o fluxo completo pelo **Collection Runner**, execute a coleção na
ordem em que as pastas aparecem. O script da criação aprovada gera
`idempotency_key` e `reference`, e captura `payment_id`; as requisições seguintes
reutilizam essas variáveis para testar replay, conflito, consulta e filtros. A
coleção também cobre autenticação, validações, pagamento recusado e assinaturas
de webhook inválidas.

As requisições de health check, autenticação, validação, histórico, paginação,
UUID inválido, pagamento inexistente e webhooks podem ser executadas
individualmente. Para executar replay, conflito, consulta do pagamento capturado
ou filtro por `reference` isoladamente, execute antes **Create approved payment**
ou preencha manualmente `payment_id`, `idempotency_key` e `reference` no ambiente.
Cada requisição possui assertions para status e contrato da resposta.

Os cenários aprovado e recusado usam PaymentMethods de teste da Stripe e exigem
que `STRIPE_SECRET_KEY` esteja configurada com uma chave de test mode. Nenhuma
chave da Stripe é armazenada na coleção ou no ambiente versionado.

## Criar um pagamento

O header `Idempotency-Key` é obrigatório e deve conter um UUID.

```http
POST /payments
Content-Type: application/json
Authorization: Bearer your-api-key
Idempotency-Key: 0ac9af1e-d972-4db1-a508-3c33d46faf17
```

```json
{
  "amountInCents": 3990,
  "reference": "order-123",
  "paymentMethodId": "pm_card_visa"
}
```

Exemplo com cURL:

```bash
curl --request POST http://localhost:3000/payments \
  --header "Content-Type: application/json" \
  --header "Authorization: Bearer your-api-key" \
  --header "Idempotency-Key: 0ac9af1e-d972-4db1-a508-3c33d46faf17" \
  --data '{
    "amountInCents": 3990,
    "reference": "order-123",
    "paymentMethodId": "pm_card_visa"
  }'
```

Exemplo no PowerShell:

```powershell
$headers = @{
  Authorization = 'Bearer your-api-key'
  'Idempotency-Key' = '0ac9af1e-d972-4db1-a508-3c33d46faf17'
}

$body = @{
  amountInCents = 3990
  reference = 'order-123'
  paymentMethodId = 'pm_card_visa'
} | ConvertTo-Json

Invoke-RestMethod `
  -Method Post `
  -Uri http://localhost:3000/payments `
  -Headers $headers `
  -ContentType 'application/json' `
  -Body $body
```

Resposta de sucesso:

```json
{
  "id": "74dd5f87-b96c-4e4b-8793-b8d67947f044",
  "amountInCents": 3990,
  "currency": "BRL",
  "method": "card",
  "reference": "order-123",
  "status": "approved",
  "providerPaymentId": "pi_123",
  "createdAt": "2026-12-03T20:00:00.000Z",
  "updatedAt": "2026-12-03T20:00:01.000Z"
}
```

Os identificadores e datas da resposta variam a cada pagamento.

## Idempotência

A criação exige o header:

```text
Idempotency-Key
```

Regras:

- deve ser um UUID;
- representa uma única intenção de pagamento;
- a mesma chave e os mesmos dados devolvem o pagamento existente;
- a mesma chave com valor, referência ou PaymentMethod diferente retorna `409`;
- a chave também é encaminhada à Stripe.

A restrição `UNIQUE` no PostgreSQL protege a chave no banco.

Em requisições concorrentes, o PostgreSQL coordena qual inserção vence. Somente
a requisição que persistiu o pagamento chama a Stripe; as demais recuperam o
mesmo registro e aplicam as regras acima. Como o pagamento é salvo antes da
chamada externa, uma resposta concorrente com os mesmos dados pode apresentar o
estado `pending` enquanto a requisição vencedora ainda conclui o processamento.

## Consultar um pagamento

```http
GET /payments/74dd5f87-b96c-4e4b-8793-b8d67947f044
Authorization: Bearer your-api-key
```

## Histórico de pagamentos

```http
GET /payments?page=1&limit=20&status=approved&reference=order-123
Authorization: Bearer your-api-key
```

Filtros disponíveis:

| Parâmetro     | Descrição                           | Padrão     |
| ------------- | ----------------------------------- | ---------- |
| `page`        | Página atual                        | `1`        |
| `limit`       | Itens por página, entre `1` e `100` | `20`       |
| `status`      | Estado do pagamento                 | Todos      |
| `reference`   | Referência exata                    | Todas      |
| `createdFrom` | Data inicial em formato ISO 8601    | Sem limite |
| `createdTo`   | Data final em formato ISO 8601      | Sem limite |

Os pagamentos são ordenados por `createdAt` do mais recente para o mais antigo.

A contagem e a consulta da página são executadas na mesma transação do banco.

## Webhook da Stripe

O endpoint recebe eventos em:

```http
POST /webhooks/stripe
```

O header `Stripe-Signature` é obrigatório.

A assinatura é validada contra o corpo bruto original da requisição usando `STRIPE_WEBHOOK_SECRET`.

Requisições sem assinatura válida retornam:

```http
400 Bad Request
```

```json
{
  "error": "invalid_webhook_signature",
  "message": "Stripe webhook signature is invalid"
}
```

Eventos autenticados são reconhecidos com:

```json
{
  "received": true
}
```

## Testar o webhook com Stripe CLI

Autentique a CLI:

```bash
stripe login
```

Inicie o encaminhamento dos eventos suportados:

```bash
stripe listen \
  --events payment_intent.succeeded,payment_intent.processing,payment_intent.payment_failed,payment_intent.canceled \
  --forward-to localhost:3000/webhooks/stripe
```

No PowerShell:

```powershell
stripe listen --events payment_intent.succeeded,payment_intent.processing,payment_intent.payment_failed,payment_intent.canceled --forward-to localhost:3000/webhooks/stripe
```

A CLI exibirá um segredo iniciado por `whsec_`. Configure esse valor como `STRIPE_WEBHOOK_SECRET` no `.env` e reinicie a aplicação.

Exemplos de eventos:

```bash
stripe trigger payment_intent.succeeded
stripe trigger payment_intent.processing
stripe trigger payment_intent.payment_failed
stripe trigger payment_intent.canceled
```

Eventos criados diretamente por `stripe trigger` podem utilizar PaymentIntents que não existem no banco local. Nessa situação, a API retorna sucesso sem alterar pagamentos.

Para observar a sincronização, utilize um PaymentIntent criado pelo `POST /payments` e acompanhe os eventos encaminhados pela Stripe CLI.

## Swagger UI

Com a aplicação em execução, acesse:

```text
http://localhost:3000/docs/
```

O Swagger UI documenta:

- endpoints;
- parâmetros;
- headers;
- schemas;
- exemplos;
- códigos de resposta;
- autenticação Bearer por API key;
- assinatura e respostas do webhook.

A interface permite executar requisições locais com o botão **Try it out**. Use o botão **Authorize** para informar a API key antes de chamar as operações de pagamentos.

## Integração Stripe

A integração utiliza o SDK oficial da Stripe e a API PaymentIntents.

O adaptador `StripePaymentGateway` está isolado atrás da porta `PaymentGateway`. Os casos de uso não dependem diretamente do SDK.

A aplicação envia:

- valor em centavos;
- moeda `brl`;
- PaymentMethod de cartão;
- referência;
- identificador local nos metadados;
- chave de idempotência.

Conversão de estados durante a criação:

| Stripe                    | Aplicação  |
| ------------------------- | ---------- |
| `succeeded`               | `approved` |
| `processing`              | `pending`  |
| `requires_action`         | `pending`  |
| `requires_capture`        | `pending`  |
| `requires_confirmation`   | `pending`  |
| `requires_payment_method` | `declined` |
| `canceled`                | `failed`   |

A validação do webhook está isolada em `StripeWebhookVerifier`, atrás da porta `PaymentWebhookVerifier`.

O caso de uso recebe somente um evento normalizado e não depende diretamente do SDK da Stripe.

## Tratamento de erros

O middleware global converte erros conhecidos em respostas HTTP consistentes.

| Situação                         | Status HTTP                 |
| -------------------------------- | --------------------------- |
| Corpo ou identificador inválido  | `400 Bad Request`           |
| PaymentMethod inválido           | `400 Bad Request`           |
| Assinatura do webhook inválida   | `400 Bad Request`           |
| API key ausente ou inválida      | `401 Unauthorized`          |
| Pagamento não encontrado         | `404 Not Found`             |
| Conflito de idempotência         | `409 Conflict`              |
| Falha na integração com a Stripe | `502 Bad Gateway`           |
| Erro inesperado                  | `500 Internal Server Error` |

Erros inesperados não expõem detalhes internos.

Eventos desconhecidos e pagamentos inexistentes recebidos pelo webhook retornam `200 OK`, sem exposição de detalhes internos.

## Logs estruturados

A API utiliza Pino para emitir logs JSON.

Cada requisição possui um `requestId`. O cliente pode enviar um UUID no header `X-Request-Id`; quando ausente ou inválido, a aplicação gera um UUID.

O mesmo valor é devolvido no header:

```text
X-Request-Id
```

Cada conclusão de requisição registra:

- `requestId`;
- método;
- caminho;
- status HTTP;
- duração.

Erros inesperados usam o mesmo identificador de correlação.

Headers, bodies e query strings não são registrados. Credenciais, cookies e chaves de idempotência também estão configurados para redação defensiva.

Corpos de webhook, assinaturas e segredos da Stripe não são registrados.

O nível mínimo é configurado por `LOG_LEVEL`. O padrão é `info`.

## Testes

Execute os testes unitários:

```bash
npm test
```

Execute os testes de integração:

```bash
npm run test:integration
```

Os testes de integração usam o banco definido em `DATABASE_URL` e executam `deleteMany()` na tabela `payments`.

Use somente um banco local ou descartável.

Execute todos os testes:

```bash
npm run test:all
```

Modo de observação:

```bash
npm run test:watch
```

Os testes unitários do gateway utilizam um cliente Stripe simulado e não fazem chamadas externas.

Os testes do webhook geram assinaturas localmente com o SDK da Stripe e também não fazem chamadas externas.

## Integração contínua

O workflow do GitHub Actions é executado automaticamente em:

- pull requests direcionados à branch `main`;
- pushes enviados à branch `main`.

A pipeline utiliza Node.js 24 e um serviço PostgreSQL isolado e descartável. As dependências são instaladas com `npm ci`, utilizando o cache do npm.

As seguintes validações são executadas:

- geração do Prisma Client;
- Prettier;
- typecheck;
- ESLint;
- testes unitários;
- aplicação das migrations;
- testes de integração;
- build.

Qualquer falha interrompe o job e faz a execução da pipeline falhar.

O banco da CI existe somente durante o job. A pipeline não utiliza chaves reais da Stripe nem imprime segredos nos logs.

O workflow possui somente permissão de leitura do conteúdo do repositório e um timeout para evitar execuções indefinidas.

## Qualidade

Verifique os tipos:

```bash
npm run typecheck
```

Execute o lint:

```bash
npm run lint
```

Confira a formatação:

```bash
npm run format:check
```

Aplique a formatação:

```bash
npm run format
```

Verifique problemas de whitespace:

```bash
git diff --check
```

## Build

Gere o Prisma Client e compile:

```bash
npm run build
```

Execute o build:

```bash
npm start
```

## Limitações do MVP

- somente cartão;
- somente BRL;
- Stripe test mode;
- webhook limitado a quatro eventos de PaymentIntent;
- atualização síncrona durante a requisição do webhook;
- sem dados brutos de cartão;
- sem frontend;
- sem Stripe Checkout;
- sem reembolsos;
- sem disputas;
- sem pagamentos recorrentes;
- sem captura manual;
- sem filas;
- sem Redis;
- sem armazenamento completo dos eventos;
- sem deploy público do webhook;
- autenticação com uma única API key estática;
- sem usuários, JWT, papéis ou permissões;
- sem isolamento de dados por usuário, estabelecimento ou tenant.

Em uma evolução futura, consultas e listagens deverão ser limitadas ao usuário, estabelecimento ou tenant autorizado.

## Uso de inteligência artificial

O OpenAI Codex foi utilizado como ferramenta de apoio para:

- discutir decisões de arquitetura;
- elaborar rascunhos de implementação;
- sugerir casos de teste;
- revisar escopo e consistência;
- auxiliar na documentação;
- revisar a migração do gateway para Stripe;
- auxiliar na implementação e validação do webhook da Stripe.
- auxiliar na implementação e validação da autenticação por API key.
- auxiliar na implementação e validação da pipeline de integração contínua.

O código sugerido foi revisado antes de ser incorporado. As alterações foram validadas com testes automatizados, typecheck, lint, Prettier e revisão do diff.

A ferramenta foi utilizada como suporte. As decisões finais, a integração das alterações e a validação permaneceram sob responsabilidade do desenvolvedor.
