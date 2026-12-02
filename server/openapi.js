export const openapi = {
  openapi: "3.0.3",
  info: {
    title: "Câmbio Claro API",
    version: "1.0.0",
    description:
      "API de cotações cambiais com dados da Frankfurter e autenticação com e-mail/senha ou Google."
  },
  servers: [{ url: "/api", description: "API local" }],
  tags: [
    { name: "Cotações", description: "Taxas de câmbio atuais e históricas" },
    { name: "Autenticação", description: "Sessão autenticada com Google" }
  ],
  paths: {
    "/health": {
      get: {
        tags: ["Cotações"],
        summary: "Verifica a disponibilidade da API",
        responses: {
          200: {
            description: "API disponível",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { status: { type: "string", example: "ok" } }
                }
              }
            }
          }
        }
      }
    },
    "/rates": {
      get: {
        tags: ["Cotações"],
        summary: "Obtém as cotações mais recentes para uma moeda base",
        parameters: [
          {
            in: "query",
            name: "base",
            schema: { type: "string", default: "USD", example: "USD" },
            description: "Código ISO da moeda base"
          },
          {
            in: "query",
            name: "symbols",
            schema: { type: "string", example: "BRL,EUR,GBP" },
            description: "Códigos ISO separados por vírgula"
          }
        ],
        responses: {
          200: {
            description: "Cotações atuais",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    amount: { type: "number", example: 1 },
                    base: { type: "string", example: "USD" },
                    date: { type: "string", format: "date" },
                    rates: {
                      type: "object",
                      additionalProperties: { type: "number" }
                    }
                  }
                }
              }
            }
          },
          401: { description: "É necessário autenticar-se para consultar as cotações" },
          400: { description: "Moeda inválida ou não suportada" },
          502: { description: "Provedor de cotações indisponível" }
        }
      }
    },
    "/rates/history": {
      get: {
        tags: ["Cotações"],
        summary: "Consulta o histórico diário de uma moeda",
        parameters: [
          {
            in: "query",
            name: "base",
            required: true,
            schema: { type: "string", example: "USD" }
          },
          {
            in: "query",
            name: "target",
            required: true,
            schema: { type: "string", example: "BRL" }
          },
          {
            in: "query",
            name: "days",
            schema: { type: "integer", minimum: 7, maximum: 90, default: 30 }
          }
        ],
        responses: {
          200: {
            description: "Série histórica diária",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    base: { type: "string" },
                    target: { type: "string" },
                    rates: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          date: { type: "string", format: "date" },
                          value: { type: "number" }
                        }
                      }
                    }
                  }
                }
              }
            }
          },
          401: { description: "É necessário autenticar-se para consultar as cotações" },
          400: { description: "Parâmetros inválidos" },
          502: { description: "Provedor de cotações indisponível" }
        }
      }
    },
    "/auth/config": {
      get: {
        tags: ["Autenticação"],
        summary: "Informa se o login Google está configurado",
        responses: { 200: { description: "Status da configuração OAuth" } }
      }
    },
    "/auth/register": {
      post: {
        tags: ["Autenticação"],
        summary: "Cria uma conta e inicia a sessão",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name", "email", "password"],
                properties: {
                  name: { type: "string", minLength: 2, maxLength: 120 },
                  email: { type: "string", format: "email", maxLength: 254 },
                  password: { type: "string", minLength: 8, maxLength: 72, format: "password" }
                }
              }
            }
          }
        },
        responses: {
          201: { description: "Conta criada e sessão iniciada" },
          400: { description: "Dados inválidos" },
          409: { description: "E-mail já cadastrado" },
          429: { description: "Limite de cadastros excedido" }
        }
      }
    },
    "/auth/login": {
      post: {
        tags: ["Autenticação"],
        summary: "Autentica com e-mail e senha",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email", maxLength: 254 },
                  password: { type: "string", format: "password", maxLength: 72 }
                }
              }
            }
          }
        },
        responses: {
          200: { description: "Sessão iniciada" },
          400: { description: "Dados inválidos" },
          401: { description: "Credenciais incorretas" },
          429: { description: "Limite de tentativas excedido" }
        }
      }
    },
    "/auth/me": {
      get: {
        tags: ["Autenticação"],
        summary: "Retorna o usuário da sessão atual",
        responses: { 200: { description: "Estado da sessão atual" } }
      }
    },
    "/auth/google": {
      get: {
        tags: ["Autenticação"],
        summary: "Inicia o fluxo OAuth do Google",
        responses: { 302: { description: "Redireciona para o Google" } }
      }
    },
    "/auth/logout": {
      post: {
        tags: ["Autenticação"],
        summary: "Encerra a sessão atual",
        responses: { 200: { description: "Sessão encerrada" } }
      }
    }
  }
};
