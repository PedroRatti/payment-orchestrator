const paymentSecurity = [
  {
    ApiKeyBearer: [],
  },
];

const unauthorizedResponse = {
  $ref: '#/components/responses/Unauthorized',
};

export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Payment Orchestrator API',
    version: '0.1.0',
    description:
      'API for creating, retrieving and listing card payments processed through Stripe test mode, including signed webhook synchronization.',
  },
  servers: [
    {
      url: '/',
      description: 'Current server',
    },
  ],
  tags: [
    {
      name: 'Health',
      description: 'Application health check',
    },
    {
      name: 'Payments',
      description: 'Payment creation, lookup and history',
    },
    {
      name: 'Webhooks',
      description: 'Signed Stripe event processing',
    },
  ],
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Check application health',
        operationId: 'getHealth',
        responses: {
          '200': {
            description: 'Application is healthy',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/HealthResponse',
                },
                example: {
                  status: 'ok',
                },
              },
            },
          },
        },
      },
    },
    '/payments': {
      get: {
        tags: ['Payments'],
        summary: 'List payment history',
        operationId: 'listPayments',
        security: paymentSecurity,
        parameters: [
          {
            name: 'page',
            in: 'query',
            required: false,
            description: 'Page number starting at 1',
            schema: {
              type: 'integer',
              minimum: 1,
              default: 1,
            },
          },
          {
            name: 'limit',
            in: 'query',
            required: false,
            description: 'Number of payments per page',
            schema: {
              type: 'integer',
              minimum: 1,
              maximum: 100,
              default: 20,
            },
          },
          {
            name: 'status',
            in: 'query',
            required: false,
            description: 'Payment status',
            schema: {
              type: 'string',
              enum: ['pending', 'approved', 'declined', 'failed'],
            },
          },
          {
            name: 'reference',
            in: 'query',
            required: false,
            description: 'Exact payment reference',
            schema: {
              type: 'string',
              minLength: 1,
              maxLength: 255,
            },
          },
          {
            name: 'createdFrom',
            in: 'query',
            required: false,
            description: 'Beginning of the creation period',
            schema: {
              type: 'string',
              format: 'date-time',
            },
          },
          {
            name: 'createdTo',
            in: 'query',
            required: false,
            description: 'End of the creation period',
            schema: {
              type: 'string',
              format: 'date-time',
            },
          },
        ],
        responses: {
          '200': {
            description: 'Paginated payment history',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/PaymentHistoryResponse',
                },
                example: {
                  data: [
                    {
                      id: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
                      amountInCents: 3990,
                      currency: 'BRL',
                      method: 'card',
                      reference: 'order-123',
                      status: 'approved',
                      providerPaymentId: 'pi_123',
                      createdAt: '2026-12-03T20:00:00.000Z',
                      updatedAt: '2026-12-03T20:00:01.000Z',
                    },
                  ],
                  pagination: {
                    page: 1,
                    limit: 20,
                    total: 1,
                    totalPages: 1,
                  },
                },
              },
            },
          },
          '400': {
            description: 'Invalid history query',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
                example: {
                  error: 'invalid_payment_history_query',
                  message: 'Limit must be an integer between 1 and 100',
                },
              },
            },
          },
          '401': unauthorizedResponse,
          '500': {
            $ref: '#/components/responses/InternalServerError',
          },
        },
      },
      post: {
        tags: ['Payments'],
        summary: 'Create a card payment with Stripe',
        operationId: 'createPayment',
        security: paymentSecurity,
        parameters: [
          {
            name: 'Idempotency-Key',
            in: 'header',
            required: true,
            description:
              'Unique UUID identifying the payment creation operation',
            schema: {
              type: 'string',
              format: 'uuid',
            },
            example: '0ac9af1e-d972-4db1-a508-3c33d46faf17',
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/CreatePaymentRequest',
              },
              example: {
                amountInCents: 3990,
                reference: 'order-123',
                paymentMethodId: 'pm_card_visa',
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Payment created or previously processed',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/Payment',
                },
                example: {
                  id: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
                  amountInCents: 3990,
                  currency: 'BRL',
                  method: 'card',
                  reference: 'order-123',
                  status: 'approved',
                  providerPaymentId: 'pi_123',
                  createdAt: '2026-12-03T20:00:00.000Z',
                  updatedAt: '2026-12-03T20:00:01.000Z',
                },
              },
            },
          },
          '400': {
            description:
              'Invalid request, idempotency key, PaymentMethod id or payment data',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
                examples: {
                  invalidIdempotencyKey: {
                    summary: 'Missing or invalid idempotency key',
                    value: {
                      error: 'invalid_idempotency_key',
                      message: 'Idempotency-Key must be a valid UUID',
                    },
                  },
                  invalidRequest: {
                    summary: 'Invalid request body',
                    value: {
                      error: 'invalid_request',
                      message:
                        'amountInCents must be a number, reference must be a string and paymentMethodId must be a string',
                    },
                  },
                  invalidPaymentMethodId: {
                    summary: 'Invalid Stripe PaymentMethod id',
                    value: {
                      error: 'invalid_payment_method_id',
                      message:
                        'paymentMethodId must be a valid Stripe PaymentMethod id',
                    },
                  },
                  invalidPayment: {
                    summary: 'Invalid payment',
                    value: {
                      error: 'invalid_payment',
                      message: 'Payment amount must be a positive integer',
                    },
                  },
                },
              },
            },
          },
          '401': unauthorizedResponse,
          '409': {
            description:
              'Idempotency key was already used with different payment data',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
                example: {
                  error: 'idempotency_conflict',
                  message:
                    'Idempotency key was already used with different payment data',
                },
              },
            },
          },
          '500': {
            $ref: '#/components/responses/InternalServerError',
          },
          '502': {
            description: 'Stripe gateway failure',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
                example: {
                  error: 'gateway_unavailable',
                  message: 'Unable to reach Stripe gateway',
                },
              },
            },
          },
        },
      },
    },
    '/payments/{id}': {
      get: {
        tags: ['Payments'],
        summary: 'Get a payment by id',
        operationId: 'getPayment',
        security: paymentSecurity,
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            description: 'Payment identifier',
            schema: {
              type: 'string',
              format: 'uuid',
            },
            example: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
          },
        ],
        responses: {
          '200': {
            description: 'Payment found',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/Payment',
                },
                example: {
                  id: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
                  amountInCents: 3990,
                  currency: 'BRL',
                  method: 'card',
                  reference: 'order-123',
                  status: 'approved',
                  providerPaymentId: 'pi_123',
                  createdAt: '2026-12-03T20:00:00.000Z',
                  updatedAt: '2026-12-03T20:00:01.000Z',
                },
              },
            },
          },
          '400': {
            description: 'Invalid payment identifier',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
                example: {
                  error: 'invalid_payment_id',
                  message: 'Payment id must be a valid UUID',
                },
              },
            },
          },
          '401': unauthorizedResponse,
          '404': {
            description: 'Payment not found',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
                example: {
                  error: 'payment_not_found',
                  message:
                    'Payment not found: 74dd5f87-b96c-4e4b-8793-b8d67947f044',
                },
              },
            },
          },
          '500': {
            $ref: '#/components/responses/InternalServerError',
          },
        },
      },
    },
    '/webhooks/stripe': {
      post: {
        tags: ['Webhooks'],
        summary: 'Receive signed Stripe PaymentIntent events',
        operationId: 'processStripeWebhook',
        description:
          'Validates Stripe-Signature against the original raw request body and synchronizes supported PaymentIntent status changes.',
        parameters: [
          {
            name: 'Stripe-Signature',
            in: 'header',
            required: true,
            description:
              'Signature generated by Stripe for the raw event payload',
            schema: {
              type: 'string',
            },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                description:
                  'Stripe Event payload. The original raw bytes are used for signature validation.',
                additionalProperties: true,
              },
              example: {
                id: 'evt_123',
                object: 'event',
                type: 'payment_intent.succeeded',
                data: {
                  object: {
                    id: 'pi_123',
                    object: 'payment_intent',
                  },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description:
              'Event authenticated and acknowledged, including unsupported events and unknown payments',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/WebhookResponse',
                },
                example: {
                  received: true,
                },
              },
            },
          },
          '400': {
            description: 'Missing or invalid Stripe webhook signature',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
                example: {
                  error: 'invalid_webhook_signature',
                  message: 'Stripe webhook signature is invalid',
                },
              },
            },
          },
          '500': {
            $ref: '#/components/responses/InternalServerError',
          },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      ApiKeyBearer: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'API key',
        description:
          'Static API key configured by the server through API_KEY. The key must contain at least 32 characters.',
      },
    },
    schemas: {
      HealthResponse: {
        type: 'object',
        additionalProperties: false,
        required: ['status'],
        properties: {
          status: {
            type: 'string',
            enum: ['ok'],
          },
        },
      },
      CreatePaymentRequest: {
        type: 'object',
        additionalProperties: false,
        required: ['amountInCents', 'reference', 'paymentMethodId'],
        properties: {
          amountInCents: {
            type: 'integer',
            minimum: 1,
            description: 'Payment amount in cents',
            example: 3990,
          },
          reference: {
            type: 'string',
            minLength: 1,
            maxLength: 255,
            description: 'External payment reference',
            example: 'order-123',
          },
          paymentMethodId: {
            type: 'string',
            pattern: '^pm_[a-zA-Z0-9_]+$',
            description:
              'Stripe PaymentMethod identifier. Use a test PaymentMethod such as pm_card_visa in test mode.',
            example: 'pm_card_visa',
          },
        },
      },
      Payment: {
        type: 'object',
        additionalProperties: false,
        required: [
          'id',
          'amountInCents',
          'currency',
          'method',
          'reference',
          'status',
          'createdAt',
          'updatedAt',
        ],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
          },
          amountInCents: {
            type: 'integer',
            minimum: 1,
          },
          currency: {
            type: 'string',
            enum: ['BRL'],
          },
          method: {
            type: 'string',
            enum: ['card'],
          },
          reference: {
            type: 'string',
            maxLength: 255,
          },
          status: {
            type: 'string',
            enum: ['pending', 'approved', 'declined', 'failed'],
          },
          providerPaymentId: {
            type: 'string',
            description: 'Stripe PaymentIntent identifier',
            example: 'pi_123',
          },
          failureCode: {
            type: 'string',
          },
          failureMessage: {
            type: 'string',
          },
          createdAt: {
            type: 'string',
            format: 'date-time',
          },
          updatedAt: {
            type: 'string',
            format: 'date-time',
          },
        },
      },
      PaymentHistoryResponse: {
        type: 'object',
        additionalProperties: false,
        required: ['data', 'pagination'],
        properties: {
          data: {
            type: 'array',
            items: {
              $ref: '#/components/schemas/Payment',
            },
          },
          pagination: {
            $ref: '#/components/schemas/Pagination',
          },
        },
      },
      Pagination: {
        type: 'object',
        additionalProperties: false,
        required: ['page', 'limit', 'total', 'totalPages'],
        properties: {
          page: {
            type: 'integer',
            minimum: 1,
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 100,
          },
          total: {
            type: 'integer',
            minimum: 0,
          },
          totalPages: {
            type: 'integer',
            minimum: 0,
          },
        },
      },
      WebhookResponse: {
        type: 'object',
        additionalProperties: false,
        required: ['received'],
        properties: {
          received: {
            type: 'boolean',
            enum: [true],
          },
        },
      },
      ErrorResponse: {
        type: 'object',
        additionalProperties: false,
        required: ['error', 'message'],
        properties: {
          error: {
            type: 'string',
          },
          message: {
            type: 'string',
          },
        },
      },
    },
    responses: {
      Unauthorized: {
        description: 'Missing or invalid API key',
        headers: {
          'WWW-Authenticate': {
            description: 'Bearer authentication challenge',
            schema: {
              type: 'string',
              example: 'Bearer realm="payment-orchestrator"',
            },
          },
        },
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/ErrorResponse',
            },
            example: {
              error: 'unauthorized',
              message: 'Authentication required',
            },
          },
        },
      },
      InternalServerError: {
        description: 'Unexpected internal error',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/ErrorResponse',
            },
            example: {
              error: 'internal_server_error',
              message: 'An unexpected error occurred',
            },
          },
        },
      },
    },
  },
};
