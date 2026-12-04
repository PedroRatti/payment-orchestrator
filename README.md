# Payment Orchestrator

API back-end para criação, consulta e listagem de pagamentos com cartão, integrada ao ambiente de teste da Stripe.

O projeto foi desenvolvido como parte de um desafio técnico para demonstrar organização de código, integração com serviços externos, persistência, validação, idempotência, observabilidade e documentação de APIs.

## Funcionalidades

- Criação de pagamentos com cartão.
- Integração com Stripe PaymentIntents em test mode.
- Consulta de pagamentos pelo identificador.
- Histórico paginado de pagamentos.
- Filtros por status, referência e período.
- Idempotência obrigatória na criação.
- Persistência no PostgreSQL.
- Controle dos estados do pagamento.
- Tratamento centralizado de erros.
- Logs estruturados com correlação de requisições.
- Containerização da API e do banco de dados.
- Documentação OpenAPI com Swagger UI.
- Testes unitários e de integração.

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

As camadas internas não dependem diretamente do SDK da Stripe ou do Prisma. A integração externa fica atrás da porta `PaymentGateway`, e a persistência fica atrás das portas de repositório.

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

A chave secreta da Stripe é usada somente no servidor e nunca deve ser enviada ao cliente, registrada nos logs ou versionada.

## Pré-requisitos

Antes de iniciar, instale:

- Node.js 24 ou superior;
- npm;
- Docker com Docker Compose;
- Git;
- uma conta Stripe com acesso às chaves de teste.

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

O arquivo `.env` é ignorado pelo Git.

Não coloque uma chave real no `.env.example`, README, código-fonte, logs, issues ou commits.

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

| Variável            | Descrição                                | Exemplo                                                                            |
| ------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------- |
| `PORT`              | Porta HTTP publicada no host             | `3000`                                                                             |
| `LOG_LEVEL`         | Nível mínimo dos logs                    | `info`                                                                             |
| `POSTGRES_DB`       | Nome do banco PostgreSQL                 | `payment_orchestrator`                                                             |
| `POSTGRES_USER`     | Usuário do PostgreSQL                    | `postgres`                                                                         |
| `POSTGRES_PASSWORD` | Senha do PostgreSQL local                | `postgres`                                                                         |
| `POSTGRES_PORT`     | Porta local do PostgreSQL                | `5432`                                                                             |
| `DATABASE_URL`      | URL utilizada pelo Prisma fora do Docker | `postgresql://postgres:postgres@localhost:5432/payment_orchestrator?schema=public` |
| `STRIPE_SECRET_KEY` | Chave secreta do ambiente de teste       | `sk_test_...`                                                                      |

## Docker Compose

O Docker Compose executa a API e o PostgreSQL em containers integrados.

Construa a imagem e inicie os serviços:

```bash
docker compose up --build -d
```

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

As variáveis `DATABASE_URL` e `STRIPE_SECRET_KEY` devem estar configuradas.

## Endpoints

| Método | Rota            | Descrição                                |
| ------ | --------------- | ---------------------------------------- |
| `GET`  | `/health`       | Verifica a disponibilidade da aplicação  |
| `GET`  | `/payments`     | Lista o histórico de pagamentos          |
| `POST` | `/payments`     | Cria um pagamento com cartão             |
| `GET`  | `/payments/:id` | Consulta um pagamento pelo identificador |
| `GET`  | `/docs/`        | Exibe o Swagger UI                       |

## Criar um pagamento

O header `Idempotency-Key` é obrigatório e deve conter um UUID.

```http
POST /payments
Content-Type: application/json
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

## Consultar um pagamento

```http
GET /payments/74dd5f87-b96c-4e4b-8793-b8d67947f044
```

## Histórico de pagamentos

```http
GET /payments?page=1&limit=20&status=approved&reference=order-123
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
- códigos de resposta.

A interface permite executar requisições locais com o botão **Try it out**.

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

Conversão de estados:

| Stripe                    | Aplicação  |
| ------------------------- | ---------- |
| `succeeded`               | `approved` |
| `processing`              | `pending`  |
| `requires_action`         | `pending`  |
| `requires_capture`        | `pending`  |
| `requires_confirmation`   | `pending`  |
| `requires_payment_method` | `declined` |
| `canceled`                | `failed`   |

Esta versão não implementa webhooks. Estados assíncronos permanecem como `pending` até uma futura sincronização.

## Tratamento de erros

O middleware global converte erros conhecidos em respostas HTTP consistentes.

| Situação                         | Status HTTP                 |
| -------------------------------- | --------------------------- |
| Corpo ou identificador inválido  | `400 Bad Request`           |
| PaymentMethod inválido           | `400 Bad Request`           |
| Pagamento inválido               | `400 Bad Request`           |
| Pagamento não encontrado         | `404 Not Found`             |
| Conflito de idempotência         | `409 Conflict`              |
| Falha na integração com a Stripe | `502 Bad Gateway`           |
| Erro inesperado                  | `500 Internal Server Error` |

Erros inesperados não expõem detalhes internos.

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
- sem dados brutos de cartão;
- sem frontend;
- sem Stripe Checkout;
- sem webhooks;
- sem reembolsos;
- sem pagamentos recorrentes;
- sem captura manual;
- sem autenticação e autorização.

Quando autenticação for implementada, consultas e listagens deverão ser limitadas ao usuário, estabelecimento ou tenant autorizado.

## Uso de inteligência artificial

O OpenAI Codex foi utilizado como ferramenta de apoio para:

- discutir decisões de arquitetura;
- elaborar rascunhos de implementação;
- sugerir casos de teste;
- revisar escopo e consistência;
- auxiliar na documentação;
- revisar a migração do gateway para Stripe.

O código sugerido foi revisado antes de ser incorporado. As alterações foram validadas com testes automatizados, typecheck, lint, Prettier e revisão do diff.

A ferramenta foi utilizada como suporte. As decisões finais, a integração das alterações e a validação permaneceram sob responsabilidade do desenvolvedor.
