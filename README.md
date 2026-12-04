# Payment Orchestrator

API back-end para criação e consulta de pagamentos Pix, integrada ao ambiente de testes do gateway Juntos Se Faz.

O projeto foi desenvolvido como parte de um desafio técnico para demonstrar organização de código, integração com serviços externos, persistência de dados, validação, tratamento de erros e documentação de APIs.

## Funcionalidades

- Criação de pagamentos Pix.
- Consulta de pagamentos pelo identificador.
- Histórico de pagamentos com paginação e filtros.
- Idempotência na criação de pagamentos.
- Integração com o gateway Juntos Se Faz.
- Persistência de pagamentos no PostgreSQL.
- Controle dos estados do pagamento.
- Tratamento centralizado de erros.
- Logs estruturados com correlação de requisições.
- Documentação OpenAPI com Swagger UI.
- Testes unitários e de integração.

## Tecnologias

- Node.js 24
- TypeScript
- Express 5
- Prisma ORM
- PostgreSQL
- Docker Compose
- Pino
- Vitest
- Swagger UI
- ESLint
- Prettier

## Arquitetura

O projeto utiliza princípios de Clean Architecture, separando regras de negócio, casos de uso, contratos e detalhes de infraestrutura.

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
│   └── gateways/
├── presentation/
│   └── http/
│       ├── controllers/
│       ├── docs/
│       ├── middlewares/
│       └── routes/
└── main/
```

### Responsabilidades

- `domain`: entidades, regras de negócio e erros de domínio.
- `application`: casos de uso e portas que definem os contratos da aplicação.
- `infrastructure`: implementações do Prisma e do gateway de pagamento.
- `presentation`: controllers, rotas, documentação e tratamento HTTP.
- `main`: composição e inicialização das dependências.

As camadas internas não dependem das implementações de infraestrutura.

## Fluxo de criação de pagamento

```text
POST /payments
    → CreatePaymentController
    → CreatePaymentUseCase
    → PrismaPaymentRepository
    → JuntosSeFazPaymentGateway
    → atualização do pagamento
    → resposta HTTP
```

O pagamento é inicialmente persistido com status `pending`. Depois da chamada ao gateway, os dados retornados pelo provedor e o status final são atualizados no banco.

Os estados atualmente suportados são:

- `pending`
- `approved`
- `declined`
- `failed`

O MVP suporta somente pagamentos Pix em BRL.

## Pré-requisitos

Antes de iniciar, instale:

- Node.js 24 ou superior.
- npm.
- Docker com Docker Compose.
- Git.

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

## Variáveis de ambiente

Crie o arquivo `.env` a partir do exemplo disponível no repositório.

Linux ou macOS:

```bash
cp .env.example .env
```

PowerShell:

```powershell
Copy-Item .env.example .env
```

Variáveis disponíveis:

| Variável                  | Descrição                          | Exemplo                                                                            |
| ------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------- |
| `PORT`                    | Porta da API HTTP                  | `3000`                                                                             |
| `LOG_LEVEL`               | Nível mínimo dos logs estruturados | `info`                                                                             |
| `POSTGRES_DB`             | Nome do banco PostgreSQL           | `payment_orchestrator`                                                             |
| `POSTGRES_USER`           | Usuário do PostgreSQL              | `postgres`                                                                         |
| `POSTGRES_PASSWORD`       | Senha do PostgreSQL local          | `postgres`                                                                         |
| `POSTGRES_PORT`           | Porta local do PostgreSQL          | `5432`                                                                             |
| `DATABASE_URL`            | URL utilizada pelo Prisma          | `postgresql://postgres:postgres@localhost:5432/payment_orchestrator?schema=public` |
| `JUNTOS_SE_FAZ_BASE_URL`  | URL base do gateway                | `https://www.juntosefaz.com.br/gateway/api/v1`                                     |
| `JUNTOS_SE_FAZ_API_TOKEN` | Token do ambiente de testes        | fornecido pelo gateway                                                             |

Preencha `JUNTOS_SE_FAZ_API_TOKEN` com um token válido do ambiente de testes.

Não publique o arquivo `.env` nem credenciais reais no repositório.

## Docker Compose

O Docker Compose executa a API e o PostgreSQL em containers integrados.

Construa as imagens e inicie os serviços:

```bash
docker compose up --build -d
```

Aguarde até que os serviços estejam saudáveis:

```bash
docker compose ps
```

A API aplica automaticamente as migrations pendentes antes de iniciar o servidor. Se uma migration falhar, o container da API é encerrado e o servidor não é iniciado.

Por padrão, os serviços ficam disponíveis em:

```text
API:        http://localhost:3000
Swagger UI: http://localhost:3000/docs/
PostgreSQL: localhost:5432
```

Verifique o healthcheck da API:

```bash
curl http://localhost:3000/health
```

No PowerShell:

```powershell
Invoke-RestMethod http://localhost:3000/health
```

Acompanhe os logs:

```bash
docker compose logs -f api
```

Encerre os containers:

```bash
docker compose down
```

O volume do PostgreSQL é preservado por padrão. Para também apagar os dados locais:

```bash
docker compose down --volumes
```

Use `--volumes` somente quando quiser remover definitivamente os dados do banco local.

### Execução parcial

Para iniciar somente o PostgreSQL e executar a API diretamente com Node.js:

```bash
docker compose up -d postgres
```

Gere o Prisma Client:

```bash
npm run prisma:generate
```

Aplique migrations de desenvolvimento:

```bash
npm run db:migrate
```

Confira o estado das migrations:

```bash
npm run db:status
```

## Executando a API

A forma recomendada de executar todo o ambiente é com Docker Compose, conforme descrito na seção anterior.

Para executar somente a API diretamente na máquina, com o PostgreSQL já iniciado:

```bash
npm run dev
```

A API ficará disponível, por padrão, em:

```text
http://localhost:3000
```

O servidor exige que as variáveis `DATABASE_URL` e `JUNTOS_SE_FAZ_API_TOKEN` estejam configuradas.

## Endpoints

| Método | Rota            | Descrição                                |
| ------ | --------------- | ---------------------------------------- |
| `GET`  | `/health`       | Verifica a disponibilidade da aplicação  |
| `GET`  | `/payments`     | Lista o histórico de pagamentos          |
| `POST` | `/payments`     | Cria um pagamento Pix                    |
| `GET`  | `/payments/:id` | Consulta um pagamento pelo identificador |
| `GET`  | `/docs/`        | Exibe o Swagger UI                       |

### Criar pagamento

```http
POST /payments
Content-Type: application/json
Idempotency-Key: 0ac9af1e-d972-4db1-a508-3c33d46faf17
```

```json
{
  "amountInCents": 3990,
  "reference": "order-123"
}
```

O header `Idempotency-Key` é obrigatório e deve conter um UUID único por intenção de pagamento. A mesma chave deve ser reutilizada somente ao repetir a mesma operação.

### Consultar pagamento

```http
GET /payments/74dd5f87-b96c-4e4b-8793-b8d67947f044
```

### Histórico de pagamentos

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

Os pagamentos são retornados do mais recente para o mais antigo.

## Swagger UI

Com a aplicação em execução, acesse:

```text
http://localhost:3000/docs/
```

O Swagger UI apresenta os endpoints, parâmetros, schemas, exemplos e códigos HTTP. A interface também permite executar requisições contra a API local utilizando o botão **Try it out**.

## Testes

Execute os testes unitários:

```bash
npm test
```

Execute os testes de integração:

```bash
npm run test:integration
```

Os testes de integração utilizam o banco configurado em `DATABASE_URL` e removem os registros da tabela de pagamentos durante a preparação dos cenários. Utilize somente um banco local ou descartável para executá-los.

Execute todos os testes:

```bash
npm run test:all
```

Execute em modo de observação:

```bash
npm run test:watch
```

## Qualidade do código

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

Gere o Prisma Client e compile a aplicação:

```bash
npm run build
```

Execute o build:

```bash
npm start
```

## Integração de pagamento

A integração escolhida foi o gateway Juntos Se Faz em ambiente de testes.

A implementação do gateway está isolada atrás da porta `PaymentGateway`. Dessa forma, os casos de uso não dependem diretamente do cliente HTTP ou de detalhes específicos do provedor.

A integração envia:

- valor do pagamento;
- moeda BRL;
- método Pix;
- referência externa.

A resposta do gateway é convertida para os estados e dados utilizados pelo domínio da aplicação.

## Tratamento de erros

A API utiliza um middleware global para converter erros conhecidos em respostas HTTP consistentes.

| Situação                        | Status HTTP                 |
| ------------------------------- | --------------------------- |
| Corpo ou identificador inválido | `400 Bad Request`           |
| Pagamento inválido              | `400 Bad Request`           |
| Pagamento não encontrado        | `404 Not Found`             |
| Falha no gateway                | `502 Bad Gateway`           |
| Erro inesperado                 | `500 Internal Server Error` |

Erros inesperados não expõem detalhes internos na resposta.

## Logs estruturados

A API utiliza o Pino para emitir logs estruturados em JSON.

Cada requisição recebe um identificador de correlação. O cliente pode enviar um UUID no header `X-Request-Id`; quando o header não é informado ou não contém um UUID válido, a API gera um novo identificador. O mesmo valor é devolvido no header `X-Request-Id` da resposta.

Ao concluir uma requisição, a aplicação registra:

- identificador da requisição;
- método HTTP;
- caminho acessado;
- status HTTP;
- duração em milissegundos.

Erros inesperados são registrados com o mesmo identificador da requisição. Erros esperados de domínio, aplicação ou integração continuam sendo convertidos em respostas HTTP sem serem registrados como falhas internas.

Headers, bodies e query strings não são incluídos nos logs HTTP. Credenciais, cookies e chaves de idempotência também estão configurados para redação defensiva no logger.

O nível mínimo pode ser configurado por meio de `LOG_LEVEL`. O valor padrão é `info`; durante os testes, quando a variável não é definida, os logs são silenciados.

Exemplo de execução com logs de depuração:

```powershell
$env:LOG_LEVEL = 'debug'
npm run dev
```

## Uso de inteligência artificial

O OpenAI Codex foi utilizado como ferramenta de apoio durante o desenvolvimento para:

- discutir decisões de arquitetura;
- elaborar rascunhos de implementações;
- sugerir casos de teste;
- revisar escopo e consistência das alterações;
- auxiliar na elaboração da documentação.

O código sugerido foi revisado antes de ser incorporado ao projeto. As alterações foram validadas com testes automatizados, verificação de tipos, lint e formatação.

A ferramenta foi utilizada como suporte. As decisões finais, a integração das alterações e a validação do funcionamento permaneceram sob responsabilidade do desenvolvedor.
