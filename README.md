# Câmbio Claro

Aplicação web de cotações monetárias com React, TypeScript e Vite no frontend; Express no backend; contas persistidas em MySQL com login por e-mail/senha ou Google; e cotações externas da API Frankfurter (referência do Banco Central Europeu). A interface e a API estão em português.

É necessário entrar ou criar uma conta para acessar o painel e consultar as cotações. As rotas de cotações da API também exigem uma sessão autenticada.

Senhas são armazenadas com hash bcrypt, sessões são persistidas no MySQL e as rotas de cadastro/login têm limites de tentativas. Em produção, configure `SESSION_SECRET` com um segredo aleatório forte, HTTPS e `MYSQL_SSL=true` quando exigido pelo provedor.

## Rotas da API

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/api/health` | Verifica se a API está disponível |
| `GET` | `/api/rates?base=USD&symbols=BRL,EUR,GBP` | Obtém cotações atuais da Frankfurter |
| `GET` | `/api/rates/history?base=USD&target=BRL&days=30` | Obtém histórico diário (7–90 dias) |
| `GET` | `/api/auth/config` | Informa se o login Google está configurado |
| `GET` | `/api/auth/me` | Consulta a sessão e o usuário autenticado |
| `POST` | `/api/auth/register` | Cria usuário com e-mail e senha |
| `POST` | `/api/auth/login` | Autentica com e-mail e senha |
| `GET` | `/api/auth/google` | Inicia o login com Google |
| `POST` | `/api/auth/logout` | Encerra a sessão |
| `GET` | `/api-docs` | Interface Swagger/OpenAPI |

As moedas disponíveis são USD, BRL, EUR, GBP, JPY, CAD, AUD, CHF, CNY, MXN, ARS, NZD e ZAR. A API Frankfurter pode não oferecer uma nova cotação em feriados e fins de semana; nesses casos, a data retornada corresponde ao último dia útil disponível.
