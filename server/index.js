import express from "express";
import cors from "cors";
import session from "express-session";
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import rateLimit from "express-rate-limit";
import { randomBytes, timingSafeEqual } from "node:crypto";
import swaggerUi from "swagger-ui-express";
import bcrypt from "bcryptjs";
import { openapi } from "./openapi.js";
import { pool, sessionConnection } from "./db.js";
import { normalizeEmail, validateLogin, validateRegistration } from "./auth-validation.js";
import { MySQLSessionStore } from "./mysql-session-store.js";

let migrationRows;
try {
  [migrationRows] = await pool.query("SELECT migration FROM schema_migrations");
} catch (error) {
  if (error.code === "ER_NO_SUCH_TABLE") {
    throw new Error("As migrações ainda não foram executadas. Rode `npm run migrate` antes de iniciar a API.");
  }
  throw error;
}
const appliedMigrations = new Set(migrationRows.map((row) => row.migration));
if (!appliedMigrations.has("001_create_users.sql") || !appliedMigrations.has("002_create_sessions.sql")) {
  throw new Error("O banco ainda não foi migrado. Execute `npm run migrate` antes de iniciar a API.");
}

const app = express();
const port = Number(process.env.PORT) || 3001;
const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
const sessionSecret = process.env.SESSION_SECRET;
const sessionStore = new MySQLSessionStore(sessionConnection);
const supportedCurrencies = new Set([
  "ARS", "AUD", "BRL", "CAD", "CHF", "CNY", "EUR", "GBP", "JPY", "MXN",
  "NZD", "USD", "ZAR"
]);
const googleConfigured = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
);
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." }
});
const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Muitas tentativas de cadastro. Tente novamente mais tarde." }
});
const dummyPasswordHash = await bcrypt.hash("unmatched-account-password", 12);

if (process.env.NODE_ENV === "production" && !sessionSecret) {
  throw new Error("SESSION_SECRET deve ser definido em produção.");
}

if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

app.use(cors({ origin: frontendUrl, credentials: true }));
app.use(express.json());
app.use(
  session({
    name: "cambio.sid",
    secret: sessionSecret || "development-only-change-me",
    resave: false,
    saveUninitialized: false,
    store: sessionStore,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 1000 * 60 * 60 * 24 * 7
    }
  })
);
sessionStore.on("error", (error) => {
  console.error("Falha ao armazenar sessões no MySQL:", error.message);
});
app.use(passport.initialize());
app.use(passport.session());

if (googleConfigured) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL:
          process.env.GOOGLE_CALLBACK_URL ||
          "http://localhost:3001/api/auth/google/callback"
      },
      async (_accessToken, _refreshToken, profile, done) => {
        const email = normalizeEmail(profile.emails?.[0]?.value);
        if (!email || profile._json.email_verified !== true) {
          return done(new Error("O Google não confirmou um e-mail verificado para esta conta."));
        }

        try {
          const [linkedRows] = await pool.execute(
            "SELECT id, email, display_name, avatar_url FROM users WHERE google_id = ?",
            [profile.id]
          );
          let user = linkedRows[0];

          if (!user) {
            const [emailRows] = await pool.execute(
              "SELECT id, email, display_name, avatar_url, google_id FROM users WHERE email = ?",
              [email]
            );
            user = emailRows[0];

            if (user && user.google_id && user.google_id !== profile.id) {
              return done(null, false, {
                message: "Este e-mail já está vinculado a outra conta Google."
              });
            }

            if (user) {
              await pool.execute(
                "UPDATE users SET google_id = ?, avatar_url = COALESCE(?, avatar_url) WHERE id = ?",
                [profile.id, profile.photos?.[0]?.value || null, user.id]
              );
            } else {
              const [result] = await pool.execute(
                "INSERT INTO users (email, display_name, google_id, avatar_url) VALUES (?, ?, ?, ?)",
                [
                  email,
                  (profile.displayName || email.split("@")[0]).slice(0, 120),
                  profile.id,
                  profile.photos?.[0]?.value || null
                ]
              );
              user = {
                id: result.insertId,
                email,
                display_name: profile.displayName || email.split("@")[0],
                avatar_url: profile.photos?.[0]?.value || null
              };
            }
          }

          return done(null, toPublicUser(user));
        } catch (error) {
          return done(error);
        }
      }
    )
  );
}

passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser(async (id, done) => {
  try {
    const [rows] = await pool.execute(
      "SELECT id, email, display_name, avatar_url FROM users WHERE id = ?",
      [id]
    );
    return done(null, rows[0] ? toPublicUser(rows[0]) : false);
  } catch (error) {
    return done(error);
  }
});

function toPublicUser(user) {
  return {
    id: String(user.id),
    name: user.display_name,
    email: user.email,
    avatar: user.avatar_url || ""
  };
}

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

app.get("/api/auth/config", (_req, res) => {
  res.json({ googleEnabled: googleConfigured });
});

app.get("/api/auth/me", (req, res) => {
  res.json({ user: req.user || null });
});

app.post("/api/auth/register", registrationLimiter, async (req, res, next) => {
  const { name, email, password } = req.body || {};
  const validationError = validateRegistration({ name, email, password });
  if (validationError) return res.status(400).json({ error: validationError });

  try {
    const normalizedEmail = normalizeEmail(email);
    const passwordHash = await bcrypt.hash(password, 12);
    const [result] = await pool.execute(
      "INSERT INTO users (email, display_name, password_hash) VALUES (?, ?, ?)",
      [normalizedEmail, name.trim(), passwordHash]
    );
    const user = toPublicUser({
      id: result.insertId,
      email: normalizedEmail,
      display_name: name.trim(),
      avatar_url: null
    });

    req.login(user, (loginError) => {
      if (loginError) return next(loginError);
      return res.status(201).json({ user });
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ error: "Já existe uma conta com este e-mail." });
    }
    return next(error);
  }
});

app.post("/api/auth/login", loginLimiter, async (req, res, next) => {
  const { email, password } = req.body || {};
  const validationError = validateLogin({ email, password });
  if (validationError) return res.status(400).json({ error: validationError });

  try {
    const normalizedEmail = normalizeEmail(email);
    const [rows] = await pool.execute(
      "SELECT id, email, display_name, password_hash, avatar_url FROM users WHERE email = ?",
      [normalizedEmail]
    );
    const account = rows[0];
    const passwordMatches = account?.password_hash
      ? await bcrypt.compare(password, account.password_hash)
      : await bcrypt.compare(password, dummyPasswordHash);

    if (!account || !account.password_hash || !passwordMatches) {
      return res.status(401).json({ error: "E-mail ou senha incorretos." });
    }

    const user = toPublicUser(account);
    req.login(user, (loginError) => {
      if (loginError) return next(loginError);
      return res.json({ user });
    });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/auth/google", (req, res, next) => {
  if (!googleConfigured) {
    return res.status(503).json({
      error: "Login Google não configurado. Defina GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET."
    });
  }
  const state = randomBytes(32).toString("hex");
  req.session.googleOAuthState = state;
  return passport.authenticate("google", { scope: ["profile", "email"], state })(
    req,
    res,
    next
  );
});

app.get(
  "/api/auth/google/callback",
  (req, res, next) => {
    if (!googleConfigured) {
      return res.redirect(`${frontendUrl}/?login=unavailable`);
    }
    const expectedState = req.session.googleOAuthState;
    delete req.session.googleOAuthState;
    const receivedState = typeof req.query.state === "string" ? req.query.state : "";
    const expected = Buffer.from(expectedState || "");
    const received = Buffer.from(receivedState);
    if (
      expected.length !== received.length ||
      expected.length === 0 ||
      !timingSafeEqual(expected, received)
    ) {
      return res.redirect(`${frontendUrl}/?login=failed`);
    }
    return passport.authenticate("google", {
      failureRedirect: `${frontendUrl}/?login=failed`
    })(req, res, next);
  },
  (_req, res) => res.redirect(`${frontendUrl}/?login=success`)
);

app.post("/api/auth/logout", (req, res, next) => {
  req.logout((logoutError) => {
    if (logoutError) return next(logoutError);
    req.session.destroy((sessionError) => {
      if (sessionError) return next(sessionError);
      res.clearCookie("cambio.sid");
      return res.json({ success: true });
    });
  });
});

function isSupportedCurrency(code) {
  return typeof code === "string" && supportedCurrencies.has(code.toUpperCase());
}

function requireAuthentication(req, res, next) {
  if (req.isAuthenticated()) return next();
  return res.status(401).json({ error: "Faça login para acessar as cotações." });
}

async function fetchFrankfurter(path) {
  let response;
  try {
    response = await fetch(`https://api.frankfurter.app${path}`, {
      signal: AbortSignal.timeout(10000)
    });
  } catch (cause) {
    const error = new Error("O provedor de cotações está indisponível.", { cause });
    error.status = 502;
    throw error;
  }
  if (!response.ok) {
    const error = new Error(`O provedor de cotações respondeu com status ${response.status}.`);
    error.status = 502;
    throw error;
  }
  return response.json();
}

app.get("/api/rates", requireAuthentication, async (req, res, next) => {
  const base = String(req.query.base || "USD").toUpperCase();
  const symbols = String(req.query.symbols || "BRL,EUR,GBP,JPY,CAD,AUD")
    .split(",")
    .map((symbol) => symbol.trim().toUpperCase())
    .filter(Boolean);

  if (!isSupportedCurrency(base) || symbols.length === 0 || symbols.length > 12) {
    return res.status(400).json({ error: "Informe moedas válidas para a cotação." });
  }
  if (symbols.some((symbol) => !isSupportedCurrency(symbol))) {
    return res.status(400).json({ error: "Uma ou mais moedas não são suportadas." });
  }

  try {
    const query = new URLSearchParams({
      from: base,
      to: [...new Set(symbols.filter((symbol) => symbol !== base))].join(",")
    });
    const result = await fetchFrankfurter(`/latest?${query}`);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

app.get("/api/rates/history", requireAuthentication, async (req, res, next) => {
  const base = String(req.query.base || "").toUpperCase();
  const target = String(req.query.target || "").toUpperCase();
  const days = Number(req.query.days || 30);

  if (
    !isSupportedCurrency(base) ||
    !isSupportedCurrency(target) ||
    base === target ||
    !Number.isInteger(days) ||
    days < 7 ||
    days > 90
  ) {
    return res.status(400).json({
      error: "Informe duas moedas diferentes e um período inteiro entre 7 e 90 dias."
    });
  }

  const end = new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - days);
  const formatDate = (date) => date.toISOString().slice(0, 10);
  const query = new URLSearchParams({ from: base, to: target });

  try {
    const result = await fetchFrankfurter(
      `/${formatDate(start)}..${formatDate(end)}?${query}`
    );
    const rates = Object.entries(result.rates || {}).map(([date, value]) => ({
      date,
      value: value[target]
    }));
    return res.json({ base, target, rates });
  } catch (error) {
    return next(error);
  }
});

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openapi));

app.use((error, _req, res, _next) => {
  console.error(error);
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600
    ? error.status
    : 500;
  res.status(status).json({
    error: status < 500
      ? error.message
      : "Não foi possível concluir a solicitação. Tente novamente em instantes."
  });
});

const server = app.listen(port, () => {
  console.log(`Câmbio Claro API disponível em http://localhost:${port}`);
  console.log(`Documentação Swagger em http://localhost:${port}/api-docs`);
  if (!googleConfigured) {
    console.warn("Login Google indisponível: configure as credenciais no arquivo .env.");
  }
});

server.on("error", (error) => {
  console.error("Falha ao iniciar a API:", error.message);
  process.exitCode = 1;
});
