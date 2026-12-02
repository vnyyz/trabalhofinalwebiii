# Câmbio Claro

Aplicação web de cotações monetárias com React, TypeScript e Vite no frontend; Express no backend; contas persistidas em MySQL com login por e-mail/senha ou Google; e cotações externas da API Frankfurter (referência do Banco Central Europeu). A interface e a API estão em português.

## Requisitos

- Node.js 20 ou superior
- npm
- Credenciais OAuth 2.0 do Google para habilitar o login Google

## Executar localmente

1. Instale as dependências na raiz:

   ```bash
   npm install
   ```

2. Copie `.env.example` para `.env` e configure o MySQL e, se quiser habilitar login Google, suas credenciais OAuth:

   ```env
   SESSION_SECRET=uma-chave-aleatoria-longa
   GOOGLE_CLIENT_ID=seu-client-id
   GOOGLE_CLIENT_SECRET=seu-client-secret
   GOOGLE_CALLBACK_URL=http://localhost:3001/api/auth/google/callback
   FRONTEND_URL=http://localhost:5173
   MYSQL_HOST=localhost
   MYSQL_PORT=3306
   MYSQL_USER=seu_usuario_mysql
   MYSQL_PASSWORD=sua_senha_mysql
   MYSQL_DATABASE=cambio_claro
   MYSQL_SSL=false
   ```

   No Google Cloud Console, crie um cliente OAuth do tipo **Aplicativo da Web**, adicione `http://localhost:3001/api/auth/google/callback` como URI de redirecionamento autorizado e configure a tela de consentimento.

   Crie o banco MySQL caso ainda não exista:

   ```sql
   CREATE DATABASE cambio_claro CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

   Configure um usuário MySQL com acesso a esse banco. Não compartilhe nem publique o arquivo `.env`.

3. Execute as migrações SQL versionadas antes de iniciar a aplicação:

   ```bash
   npm run migrate
   ```

   O comando cria `schema_migrations`, `users` e `sessions`, e registra cada migração aplicada. Pode ser executado novamente sem repetir migrações concluídas.

4. Inicie o frontend e a API:

   ```bash
   npm run dev
   ```

5. Acesse `http://localhost:5173`. A documentação interativa da API está disponível em `http://localhost:3001/api-docs`.

O login com e-mail/senha e as cotações funcionam sem credenciais Google. O login Google fica indisponível até que o OAuth seja configurado.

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
