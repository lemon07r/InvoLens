export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'InvoLens API',
    description: 'AI-powered invoice management and analysis API',
    version: '0.0.1',
    contact: {
      name: 'InvoLens Support',
    },
    license: {
      name: 'MIT',
    },
  },
  servers: [
    {
      url: 'http://localhost:3000',
      description: 'Development server',
    },
  ],
  tags: [
    { name: 'Auth', description: 'Authentication endpoints' },
    { name: 'Invoices', description: 'Invoice management' },
    { name: 'Upload', description: 'File upload' },
    { name: 'Chat', description: 'AI chat with invoices' },
    { name: 'Export', description: 'Data export' },
    { name: 'Health', description: 'Service health' },
  ],
  paths: {
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Health check',
        description: 'Check if the API is running',
        responses: {
          '200': {
            description: 'API is healthy',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/HealthResponse',
                },
              },
            },
          },
        },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register new user',
        description: 'Create a new user account',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/RegisterRequest',
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'User registered successfully',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/AuthResponse',
                },
              },
            },
          },
          '400': {
            description: 'Invalid input or user already exists',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
              },
            },
          },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Login',
        description: 'Authenticate with email and password',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/LoginRequest',
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Login successful',
            headers: {
              'Set-Cookie': {
                description: 'Session cookie',
                schema: { type: 'string' },
              },
            },
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/AuthResponse',
                },
              },
            },
          },
          '401': {
            description: 'Invalid credentials',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
              },
            },
          },
        },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Logout',
        description: 'End the current session',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': {
            description: 'Logged out successfully',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/SuccessResponse',
                },
              },
            },
          },
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get current user',
        description: 'Get the authenticated user info',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': {
            description: 'User info',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/UserResponse',
                },
              },
            },
          },
          '401': {
            description: 'Not authenticated',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
              },
            },
          },
        },
      },
    },
    '/api/invoices': {
      get: {
        tags: ['Invoices'],
        summary: 'List invoices',
        description: 'Get paginated list of invoices',
        security: [{ cookieAuth: [] }],
        parameters: [
          {
            name: 'page',
            in: 'query',
            schema: { type: 'integer', default: 1 },
            description: 'Page number',
          },
          {
            name: 'pageSize',
            in: 'query',
            schema: { type: 'integer', default: 20, maximum: 100 },
            description: 'Items per page',
          },
          {
            name: 'status',
            in: 'query',
            schema: {
              type: 'string',
              enum: ['uploaded', 'extracting', 'extracted', 'validated', 'failed', 'archived'],
            },
            description: 'Filter by status',
          },
          {
            name: 'supplierId',
            in: 'query',
            schema: { type: 'string', format: 'uuid' },
            description: 'Filter by supplier ID',
          },
        ],
        responses: {
          '200': {
            description: 'Paginated invoice list',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/InvoiceListResponse',
                },
              },
            },
          },
          '401': {
            description: 'Not authenticated',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
              },
            },
          },
        },
      },
    },
    '/api/invoices/{id}': {
      get: {
        tags: ['Invoices'],
        summary: 'Get invoice',
        description: 'Get a single invoice by ID',
        security: [{ cookieAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
            description: 'Invoice ID',
          },
        ],
        responses: {
          '200': {
            description: 'Invoice details',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/InvoiceResponse',
                },
              },
            },
          },
          '404': {
            description: 'Invoice not found',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
              },
            },
          },
        },
      },
      patch: {
        tags: ['Invoices'],
        summary: 'Update invoice',
        description: 'Update invoice fields',
        security: [{ cookieAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/UpdateInvoiceRequest',
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Invoice updated',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/InvoiceResponse',
                },
              },
            },
          },
          '404': {
            description: 'Invoice not found',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
              },
            },
          },
        },
      },
      delete: {
        tags: ['Invoices'],
        summary: 'Delete invoice',
        description: 'Archive or permanently delete an invoice',
        security: [{ cookieAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
          {
            name: 'permanent',
            in: 'query',
            schema: { type: 'boolean', default: false },
            description: 'Permanently delete instead of archiving',
          },
        ],
        responses: {
          '200': {
            description: 'Invoice deleted/archived',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/SuccessResponse',
                },
              },
            },
          },
          '404': {
            description: 'Invoice not found',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
              },
            },
          },
        },
      },
    },
    '/api/invoices/{id}/reprocess': {
      post: {
        tags: ['Invoices'],
        summary: 'Reprocess invoice',
        description: 'Re-run AI extraction on an invoice',
        security: [{ cookieAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': {
            description: 'Invoice reprocessed',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ReprocessResponse',
                },
              },
            },
          },
          '404': {
            description: 'Invoice not found',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
              },
            },
          },
        },
      },
    },
    '/api/invoices/{id}/ai-edit': {
      post: {
        tags: ['Invoices'],
        summary: 'AI edit suggestions',
        description: 'Get AI suggestions for editing invoice fields',
        security: [{ cookieAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/AIEditRequest',
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'AI suggestions',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/AIEditResponse',
                },
              },
            },
          },
        },
      },
    },
    '/api/upload': {
      post: {
        tags: ['Upload'],
        summary: 'Upload invoice PDF',
        description: 'Upload a PDF invoice for AI processing',
        security: [{ cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: {
                  file: {
                    type: 'string',
                    format: 'binary',
                    description: 'PDF file to upload',
                  },
                },
                required: ['file'],
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Upload successful',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/UploadResponse',
                },
              },
            },
          },
          '400': {
            description: 'Invalid file',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
              },
            },
          },
        },
      },
    },
    '/api/chat': {
      post: {
        tags: ['Chat'],
        summary: 'Chat with invoices',
        description: 'Ask questions about your invoices using AI',
        security: [{ cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/ChatRequest',
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Chat response',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ChatResponse',
                },
              },
            },
          },
        },
      },
    },
    '/api/chat/sessions': {
      get: {
        tags: ['Chat'],
        summary: 'List chat sessions',
        description: 'Get all chat sessions',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': {
            description: 'Chat sessions list',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ChatSessionsResponse',
                },
              },
            },
          },
        },
      },
      post: {
        tags: ['Chat'],
        summary: 'Create chat session',
        description: 'Create a new chat session',
        security: [{ cookieAuth: [] }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Session created',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ChatSessionResponse',
                },
              },
            },
          },
        },
      },
    },
    '/api/chat/history': {
      get: {
        tags: ['Chat'],
        summary: 'Get chat history',
        description: 'Get chat message history',
        security: [{ cookieAuth: [] }],
        parameters: [
          {
            name: 'limit',
            in: 'query',
            schema: { type: 'integer', default: 50 },
          },
          {
            name: 'sessionId',
            in: 'query',
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': {
            description: 'Chat history',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ChatHistoryResponse',
                },
              },
            },
          },
        },
      },
      delete: {
        tags: ['Chat'],
        summary: 'Clear chat history',
        description: 'Delete chat history',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': {
            description: 'History cleared',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/SuccessResponse',
                },
              },
            },
          },
        },
      },
    },
    '/api/export/fields': {
      get: {
        tags: ['Export'],
        summary: 'Get export fields',
        description: 'Get available fields for export',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': {
            description: 'Available export fields',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ExportFieldsResponse',
                },
              },
            },
          },
        },
      },
    },
    '/api/export/csv': {
      post: {
        tags: ['Export'],
        summary: 'Export to CSV',
        description: 'Export invoices to CSV format',
        security: [{ cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/ExportRequest',
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'CSV file',
            content: {
              'text/csv': {
                schema: {
                  type: 'string',
                  format: 'binary',
                },
              },
            },
          },
        },
      },
    },
    '/api/export/json': {
      post: {
        tags: ['Export'],
        summary: 'Export to JSON',
        description: 'Export invoices to JSON format',
        security: [{ cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/ExportRequest',
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'JSON export',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: {
                    type: 'object',
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: 'session',
        description: 'Session cookie authentication',
      },
    },
    schemas: {
      HealthResponse: {
        type: 'object',
        properties: {
          status: { type: 'string', example: 'ok' },
          timestamp: { type: 'string', format: 'date-time' },
          version: { type: 'string' },
        },
      },
      SuccessResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
        },
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
              requestId: { type: 'string' },
            },
          },
        },
      },
      RegisterRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string', minLength: 8 },
          name: { type: 'string' },
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string' },
        },
      },
      AuthResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          data: {
            type: 'object',
            properties: {
              user: {
                $ref: '#/components/schemas/User',
              },
            },
          },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          email: { type: 'string', format: 'email' },
          name: { type: 'string', nullable: true },
          workspaceId: { type: 'string', format: 'uuid' },
        },
      },
      UserResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          data: {
            $ref: '#/components/schemas/User',
          },
        },
      },
      Invoice: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          document_id: { type: 'string', format: 'uuid' },
          status: {
            type: 'string',
            enum: ['uploaded', 'extracting', 'extracted', 'validated', 'failed', 'archived'],
          },
          display_name: { type: 'string', nullable: true },
          extracted_data: { type: 'object' },
          confidence: { type: 'number', nullable: true },
          summary: { type: 'string', nullable: true },
          invoice_date: { type: 'string', format: 'date', nullable: true },
          due_date: { type: 'string', format: 'date', nullable: true },
          total_amount: { type: 'string', nullable: true },
          currency: { type: 'string', nullable: true },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
          filename: { type: 'string' },
          page_count: { type: 'integer' },
          supplier_name: { type: 'string', nullable: true },
        },
      },
      InvoiceListResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          data: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: { $ref: '#/components/schemas/Invoice' },
              },
              total: { type: 'integer' },
              page: { type: 'integer' },
              pageSize: { type: 'integer' },
              totalPages: { type: 'integer' },
              hasMore: { type: 'boolean' },
              statusCounts: {
                type: 'object',
                properties: {
                  validated: { type: 'integer' },
                  pending: { type: 'integer' },
                  failed: { type: 'integer' },
                  total: { type: 'integer' },
                },
              },
            },
          },
        },
      },
      InvoiceResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          data: { $ref: '#/components/schemas/Invoice' },
        },
      },
      UpdateInvoiceRequest: {
        type: 'object',
        properties: {
          displayName: { type: 'string', maxLength: 100 },
          extractedData: { type: 'object' },
          status: {
            type: 'string',
            enum: ['uploaded', 'extracting', 'extracted', 'validated', 'failed', 'archived'],
          },
        },
      },
      ReprocessResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          data: {
            type: 'object',
            properties: {
              extractedData: { type: 'object' },
              validation: { type: 'object' },
            },
          },
        },
      },
      AIEditRequest: {
        type: 'object',
        required: ['instruction', 'currentData'],
        properties: {
          instruction: { type: 'string', minLength: 1, maxLength: 1000 },
          currentData: { type: 'object' },
        },
      },
      AIEditResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          data: {
            type: 'object',
            properties: {
              suggestedData: { type: 'object' },
              instruction: { type: 'string' },
            },
          },
        },
      },
      UploadResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          data: {
            type: 'object',
            properties: {
              invoiceId: { type: 'string', format: 'uuid' },
              documentId: { type: 'string', format: 'uuid' },
              status: { type: 'string' },
              extractedData: { type: 'object' },
              validation: { type: 'object' },
            },
          },
        },
      },
      ChatRequest: {
        type: 'object',
        required: ['message'],
        properties: {
          message: { type: 'string', minLength: 1 },
          sessionId: { type: 'string', format: 'uuid' },
          invoiceId: { type: 'string', format: 'uuid' },
          mode: { type: 'string', enum: ['general', 'analysis', 'comparison'] },
        },
      },
      ChatResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          data: {
            type: 'object',
            properties: {
              response: { type: 'string' },
              sources: { type: 'array', items: { type: 'object' } },
              toolsUsed: { type: 'array', items: { type: 'string' } },
            },
          },
        },
      },
      ChatSessionsResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          data: {
            type: 'object',
            properties: {
              sessions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string', format: 'uuid' },
                    title: { type: 'string', nullable: true },
                    created_at: { type: 'string', format: 'date-time' },
                    updated_at: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
        },
      },
      ChatSessionResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          data: {
            type: 'object',
            properties: {
              id: { type: 'string', format: 'uuid' },
              title: { type: 'string', nullable: true },
              created_at: { type: 'string', format: 'date-time' },
              updated_at: { type: 'string', format: 'date-time' },
            },
          },
        },
      },
      ChatHistoryResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          data: {
            type: 'object',
            properties: {
              messages: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string', format: 'uuid' },
                    role: { type: 'string', enum: ['user', 'assistant'] },
                    content: { type: 'string' },
                    sources: { type: 'string', nullable: true },
                    created_at: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
        },
      },
      ExportFieldsResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          data: {
            type: 'object',
            properties: {
              fields: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    key: { type: 'string' },
                    label: { type: 'string' },
                    group: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
      ExportRequest: {
        type: 'object',
        required: ['fields'],
        properties: {
          fields: { type: 'array', items: { type: 'string' }, minItems: 1 },
          dateFrom: { type: 'string', format: 'date' },
          dateTo: { type: 'string', format: 'date' },
          status: { type: 'string' },
          supplierId: { type: 'string', format: 'uuid' },
        },
      },
    },
  },
};

export function getOpenApiSpec() {
  return openApiSpec;
}