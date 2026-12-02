import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowDownUp,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  CircleHelp,
  Clock3,
  ExternalLink,
  Globe2,
  Landmark,
  LoaderCircle,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp
} from "lucide-react";

type Currency = {
  code: string;
  name: string;
  flag: string;
  symbol: string;
};

type QuoteResponse = { amount: number; base: string; date: string; rates: Record<string, number> };
type HistoricalRate = { date: string; value: number };
type User = { id: string; name: string; email: string; avatar: string };
type AuthMode = "login" | "register";

const currencies: Currency[] = [
  { code: "USD", name: "Dólar americano", flag: "🇺🇸", symbol: "$" },
  { code: "BRL", name: "Real brasileiro", flag: "🇧🇷", symbol: "R$" },
  { code: "EUR", name: "Euro", flag: "🇪🇺", symbol: "€" },
  { code: "GBP", name: "Libra esterlina", flag: "🇬🇧", symbol: "£" },
  { code: "JPY", name: "Iene japonês", flag: "🇯🇵", symbol: "¥" },
  { code: "CAD", name: "Dólar canadense", flag: "🇨🇦", symbol: "C$" },
  { code: "AUD", name: "Dólar australiano", flag: "🇦🇺", symbol: "A$" },
  { code: "CHF", name: "Franco suíço", flag: "🇨🇭", symbol: "Fr" },
  { code: "CNY", name: "Yuan chinês", flag: "🇨🇳", symbol: "¥" },
  { code: "MXN", name: "Peso mexicano", flag: "🇲🇽", symbol: "Mex$" },
  { code: "ARS", name: "Peso argentino", flag: "🇦🇷", symbol: "AR$" },
  { code: "NZD", name: "Dólar neozelandês", flag: "🇳🇿", symbol: "NZ$" },
  { code: "ZAR", name: "Rand sul-africano", flag: "🇿🇦", symbol: "R" }
];

const defaultSymbols = "BRL,EUR,GBP,JPY,CAD,AUD,CHF,CNY";

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { credentials: "include", ...options });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || "Não foi possível concluir a solicitação.");
  }
  return payload as T;
}

function currency(code: string) {
  return currencies.find((item) => item.code === code) ?? currencies[0];
}

function money(value: number, code: string, digits = 4) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: code,
    maximumFractionDigits: digits,
    minimumFractionDigits: digits
  }).format(value);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" })
    .format(new Date(`${value}T12:00:00Z`))
    .replace(".", "");
}

function App() {
  const [base, setBase] = useState("USD");
  const [target, setTarget] = useState("BRL");
  const [amount, setAmount] = useState("1");
  const [quotes, setQuotes] = useState<QuoteResponse | null>(null);
  const [history, setHistory] = useState<HistoricalRate[]>([]);
  const [days, setDays] = useState(30);
  const [user, setUser] = useState<User | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [updatedAt, setUpdatedAt] = useState("");

  const loadQuotes = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      const data = await request<QuoteResponse>(`/api/rates?base=${base}&symbols=${defaultSymbols}`);
      setQuotes(data);
      setUpdatedAt(new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Erro ao carregar as cotações.");
    } finally {
      setLoading(false);
    }
  }, [base]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const data = await request<{ rates: HistoricalRate[] }>(
        `/api/rates/history?base=${base}&target=${target}&days=${days}`
      );
      setHistory(data.rates);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Erro ao carregar o histórico.");
    } finally {
      setHistoryLoading(false);
    }
  }, [base, target, days]);

  useEffect(() => {
    if (!authChecked || !user) {
      setLoading(false);
      return;
    }
    void loadQuotes();
  }, [authChecked, user, loadQuotes]);

  useEffect(() => {
    if (!authChecked || !user) {
      setHistoryLoading(false);
      return;
    }
    void loadHistory();
  }, [authChecked, user, loadHistory]);

  useEffect(() => {
    void Promise.all([
      request<{ user: User | null }>("/api/auth/me"),
      request<{ googleEnabled: boolean }>("/api/auth/config")
    ])
      .then(([session, config]) => {
        setUser(session.user);
        setGoogleEnabled(config.googleEnabled);
      })
      .catch(() => setNotice("Não foi possível verificar o status do login."))
      .finally(() => setAuthChecked(true));

    const params = new URLSearchParams(window.location.search);
    const loginStatus = params.get("login");
    if (loginStatus === "success") setNotice("Login realizado com sucesso.");
    if (loginStatus === "failed") setNotice("Não foi possível entrar com sua conta Google.");
    if (loginStatus === "unavailable") setNotice("Login Google ainda não configurado no servidor.");
    if (loginStatus) window.history.replaceState({}, "", window.location.pathname);
  }, []);

  const targetRate = quotes?.rates[target] ?? 0;
  const convertedAmount = Number(amount.replace(",", ".")) * targetRate;

  const chart = useMemo(() => {
    if (history.length < 2) return null;
    const values = history.map((item) => item.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || max * 0.01 || 1;
    const points = values.map((value, index) => ({
      x: 4 + (index / (values.length - 1)) * 92,
      y: 62 - ((value - min) / range) * 48,
      value
    }));
    const line = points.map((point) => `${point.x},${point.y}`).join(" ");
    const area = `4,66 ${line} 96,66`;
    return { points, line, area, min, max, first: values[0], last: values[values.length - 1] };
  }, [history]);

  const changeBase = (value: string) => {
    setBase(value);
    if (value === target) setTarget(base);
  };

  const swapCurrencies = () => {
    setBase(target);
    setTarget(base);
  };

  const logout = async () => {
    try {
      await request("/api/auth/logout", { method: "POST" });
      setUser(null);
      setNotice("Você saiu da sua conta.");
    } catch (logoutError) {
      setNotice(logoutError instanceof Error ? logoutError.message : "Não foi possível sair.");
    }
  };

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthLoading(true);
    setAuthError("");

    const formData = new FormData(event.currentTarget);
    const body = Object.fromEntries(formData.entries());
    const endpoint = authMode === "register" ? "/api/auth/register" : "/api/auth/login";

    try {
      const result = await request<{ user: User }>(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      setUser(result.user);
      setNotice(`Bem-vindo${authMode === "register" ? "" : " de volta"}, ${result.user.name.split(" ")[0]}!`);
    } catch (authFailure) {
      setAuthError(authFailure instanceof Error ? authFailure.message : "Não foi possível autenticar.");
    } finally {
      setAuthLoading(false);
    }
  };

  const visibleRates = useMemo(
    () => Object.entries(quotes?.rates || {}).filter(([code]) => code !== base).slice(0, 8),
    [base, quotes]
  );

  if (!authChecked) {
    return (
      <main className="auth-loading">
        <LoaderCircle size={22} className="spin" />
        <span>Verificando sua sessão...</span>
      </main>
    );
  }

  return (
    <main className="app-shell">
      {user && <>
      <header className="topbar">
        <a className="brand" href="#" aria-label="Câmbio Claro, início">
          <span className="brand-mark"><Landmark size={21} strokeWidth={2.2} /></span>
          <span>Câmbio<span className="brand-light">Claro</span></span>
        </a>
        <nav className="main-nav" aria-label="Navegação principal">
          <a className="nav-active" href="#mercado">Mercado</a>
          <a href="#conversor">Conversor</a>
          <a href="#historico">Histórico</a>
        </nav>
        <div className="account-area">
          <a className="docs-link" href="/api-docs" target="_blank" rel="noreferrer">
            API <ExternalLink size={13} />
          </a>
          {user ? (
            <button className="user-button" onClick={() => void logout()} title="Sair da conta">
              {user.avatar ? <img src={user.avatar} alt="" /> : <span>{user.name[0]}</span>}
              <span className="user-name">{user.name.split(" ")[0]}</span>
              <LogOut size={15} />
            </button>
          ) : (
            <button
              className="login-button"
              onClick={() => { setAuthMode("login"); setAuthError(""); }}
              type="button"
              title="Entrar ou criar uma conta"
            >
              <span>Entrar</span>
            </button>
          )}
        </div>
      </header>

      <section className="hero" id="mercado">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> CÂMBIO EM TEMPO REAL</div>
          <h1>Seu dinheiro,<br />sem <span>fronteiras.</span></h1>
          <p>As moedas do mundo em um só lugar. Acompanhe o mercado e faça escolhas com mais confiança.</p>
          <a className="hero-cta" href="#conversor">Explorar cotações <ArrowRight size={16} /></a>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="orbit orbit-one"></div><div className="orbit orbit-two"></div>
          <span className="coin coin-dollar">$</span>
          <span className="coin coin-euro">€</span>
          <span className="coin coin-real">R$</span>
          <span className="coin coin-pound">£</span>
          <div className="globe"><Globe2 size={100} strokeWidth={0.75} /></div>
          <div className="art-caption"><TrendingUp size={15} /> Mercados globais, visão local</div>
        </div>
      </section>

      {notice && (
        <div className="notice" role="status">
          <span>{notice}</span><button onClick={() => setNotice("")} aria-label="Fechar aviso">×</button>
        </div>
      )}
      {error && (
        <div className="error-banner" role="alert">
          <CircleHelp size={17} /> {error}
          <button onClick={() => { void loadQuotes(); void loadHistory(); }}><RefreshCw size={14} /> Tentar de novo</button>
        </div>
      )}

      <section className="market-section section-wrap">
        <div className="section-heading">
          <div>
            <div className="eyebrow muted-eyebrow">UM OLHAR SOBRE O MERCADO</div>
            <h2>Moedas em destaque<span className="heading-period">.</span></h2>
          </div>
          <div className="market-meta">
            <span className="live-dot"></span>
            <span>{loading ? "Atualizando..." : `Atualizado às ${updatedAt || "—"}`}</span>
            <button className="icon-button" onClick={() => void loadQuotes()} aria-label="Atualizar cotações" disabled={loading}>
              <RefreshCw size={15} className={loading ? "spin" : ""} />
            </button>
          </div>
        </div>

        <div className="rate-grid">
          {visibleRates.slice(0, 4).map(([code, rate], index) => {
            const item = currency(code);
            return (
              <article className={`rate-card rate-accent-${index + 1}`} key={code}>
                <div className="rate-card-top">
                  <span className="currency-flag">{item.flag}</span>
                  <span className="rate-chip"><ArrowUpRight size={13} /> Mercado aberto</span>
                </div>
                <div className="rate-code">{base}/{code}</div>
                <div className="rate-value">{money(rate, code)}</div>
                <div className="rate-name">{item.name}</div>
                <div className="mini-chart" aria-hidden="true">
                  <svg viewBox="0 0 120 30" preserveAspectRatio="none">
                    <path d={index % 2 === 1 ? "M0 25 C16 22,20 10,34 16 S52 27,65 14 S83 5,94 12 S108 17,120 5" : "M0 23 C15 25,21 9,36 14 S55 23,66 12 S84 19,96 8 S110 12,120 4"} />
                  </svg>
                </div>
              </article>
            );
          })}
          {loading && visibleRates.length === 0 && Array.from({ length: 4 }, (_, index) => (
            <div className="rate-card skeleton-card" key={index}><span /><span /><span /></div>
          ))}
        </div>
        <div className="market-footnote">
          <ShieldCheck size={14} /> Dados de referência do Banco Central Europeu, via Frankfurter API
          <a href="https://www.frankfurter.app/" target="_blank" rel="noreferrer">Saiba mais <ArrowRight size={12} /></a>
        </div>
      </section>

      <section className="tools-section section-wrap" id="conversor">
        <div className="section-heading compact-heading">
          <div>
            <div className="eyebrow muted-eyebrow">FERRAMENTAS PARA VOCÊ</div>
            <h2>Simples como trocar.</h2>
          </div>
          <span className="section-side-note"><Sparkles size={15} /> Sem complicação, só clareza.</span>
        </div>

        <div className="tools-grid">
          <article className="converter-card">
            <div className="card-title-row">
              <div><span className="card-icon"><ArrowDownUp size={17} /></span><h3>Conversor de moedas</h3></div>
              <span className="powered-label">AO VIVO</span>
            </div>
            <p className="card-description">Veja quanto seu dinheiro vale em outra moeda.</p>
            <div className="conversion-fields">
              <label className="conversion-field">
                <span>VOCÊ ENVIA</span>
                <div className="field-control">
                  <input aria-label="Valor para converter" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
                  <CurrencySelect value={base} onChange={changeBase} />
                </div>
              </label>
              <button className="swap-button" onClick={swapCurrencies} aria-label="Inverter moedas"><ArrowDownUp size={17} /></button>
              <label className="conversion-field">
                <span>VOCÊ RECEBE</span>
                <div className="field-control result-control">
                  <output>{Number.isFinite(convertedAmount) ? convertedAmount.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0,00"}</output>
                  <CurrencySelect value={target} onChange={setTarget} exclude={base} />
                </div>
              </label>
            </div>
            <div className="conversion-summary">
              <span>1 {base} = <strong>{money(targetRate, target)}</strong></span>
              <span><Clock3 size={13} /> {quotes?.date ? `Referência: ${formatDate(quotes.date)}` : "Buscando cotação..."}</span>
            </div>
          </article>

          <article className="chart-card" id="historico">
            <div className="card-title-row">
              <div><span className="card-icon chart-icon"><TrendingUp size={17} /></span><h3>Histórico da cotação</h3></div>
              <div className="period-switch" aria-label="Período do gráfico">
                {[7, 30, 90].map((period) => (
                  <button className={days === period ? "period-active" : ""} key={period} onClick={() => setDays(period)}>{period}d</button>
                ))}
              </div>
            </div>
            <p className="card-description">{base}/{target} · últimos {days} dias</p>
            <div className="chart-summary">
              <span>{money(targetRate, target)}</span>
              {chart && (
                <span className={chart.last >= chart.first ? "positive-change" : "negative-change"}>
                  {chart.last >= chart.first ? <ArrowUpRight size={14} /> : <ArrowDownUp size={14} />}
                  {Math.abs(((chart.last - chart.first) / chart.first) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%
                </span>
              )}
            </div>
            <div className={`chart-area ${historyLoading ? "chart-loading" : ""}`}>
              {chart ? (
                <>
                  <svg viewBox="0 0 100 70" preserveAspectRatio="none" role="img" aria-label={`Gráfico histórico de ${base} para ${target}`}>
                    <defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#49a889" stopOpacity=".22" /><stop offset="100%" stopColor="#49a889" stopOpacity="0" /></linearGradient></defs>
                    <path className="chart-fill" d={`${chart.area} Z`} />
                    <polyline className="chart-line" points={chart.line} />
                    {chart.points.length > 0 && <circle className="chart-dot" cx={chart.points[chart.points.length - 1].x} cy={chart.points[chart.points.length - 1].y} r="1.7" />}
                  </svg>
                  <div className="chart-labels"><span>{history[0]?.date ? formatDate(history[0].date) : ""}</span><span>{history[history.length - 1]?.date ? formatDate(history[history.length - 1].date) : ""}</span></div>
                </>
              ) : (
                <div className="chart-placeholder">{historyLoading ? <LoaderCircle className="spin" size={22} /> : "Histórico indisponível"}</div>
              )}
            </div>
          </article>
        </div>
      </section>

      <section className="rates-section section-wrap">
        <div className="section-heading compact-heading">
          <div>
            <div className="eyebrow muted-eyebrow">CÂMBIO INTERNACIONAL</div>
            <h2>Uma moeda, muitos destinos.</h2>
          </div>
          <label className="base-select-wrap">
            <span>MOEDA BASE</span>
            <CurrencySelect value={base} onChange={changeBase} />
          </label>
        </div>
        <div className="table-card">
          <div className="table-heading"><span>MOEDA</span><span>NOME</span><span>VALOR</span><span> </span></div>
          {visibleRates.map(([code, rate]) => {
            const item = currency(code);
            return (
              <button className="table-row" key={code} onClick={() => { setTarget(code); document.getElementById("historico")?.scrollIntoView({ behavior: "smooth" }); }}>
                <span className="table-currency"><span className="table-flag">{item.flag}</span><strong>{base}/{code}</strong></span>
                <span className="table-name">{item.name}</span>
                <span className="table-value">{money(rate, code)}</span>
                <span className="row-arrow"><ArrowRight size={16} /></span>
              </button>
            );
          })}
          {loading && visibleRates.length === 0 && <div className="empty-table">Carregando cotações...</div>}
          {!loading && visibleRates.length === 0 && <div className="empty-table">Nenhuma cotação disponível para esta moeda.</div>}
        </div>
      </section>

      <footer className="footer section-wrap">
        <a className="brand footer-brand" href="#"><span className="brand-mark"><Landmark size={18} /></span><span>Câmbio<span className="brand-light">Claro</span></span></a>
        <span>Feito para deixar o mundo um pouco mais perto.</span>
        <a href="/api-docs" target="_blank" rel="noreferrer">Documentação da API <ExternalLink size={13} /></a>
        <span className="footer-credit">Cotações de referência. Não representam oferta de investimento.</span>
      </footer>
      </>}

      {!user && (
        <div className="auth-overlay">
          <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
            <span className="auth-brand-mark"><Landmark size={21} /></span>
            <div className="eyebrow muted-eyebrow">SUA CONTA CÂMBIO CLARO</div>
            <h2 id="auth-title">{authMode === "register" ? "Crie sua conta." : "Que bom ter você de volta."}</h2>
            <p className="auth-subtitle">Acesse com seu e-mail ou continue com o Google.</p>
            {notice && <p className="auth-error" role="status">{notice}</p>}
            <div className="auth-tabs" role="tablist" aria-label="Ação da conta">
              <button type="button" role="tab" aria-selected={authMode === "login"} className={authMode === "login" ? "auth-tab-active" : ""} onClick={() => { setAuthMode("login"); setAuthError(""); }}>Entrar</button>
              <button type="button" role="tab" aria-selected={authMode === "register"} className={authMode === "register" ? "auth-tab-active" : ""} onClick={() => { setAuthMode("register"); setAuthError(""); }}>Criar conta</button>
            </div>
            <form className="auth-form" onSubmit={(event) => void submitAuth(event)}>
              {authMode === "register" && (
                <label>Nome completo
                  <input name="name" type="text" autoComplete="name" minLength={2} maxLength={120} required placeholder="Como podemos chamar você?" />
                </label>
              )}
              <label>E-mail
                <input name="email" type="email" autoComplete="email" maxLength={254} required placeholder="voce@exemplo.com" />
              </label>
              <label>Senha
                <input name="password" type="password" autoComplete={authMode === "register" ? "new-password" : "current-password"} minLength={authMode === "register" ? 8 : undefined} maxLength={72} required placeholder={authMode === "register" ? "Pelo menos 8 caracteres" : "Sua senha"} />
              </label>
              {authError && <p className="auth-error" role="alert">{authError}</p>}
              <button className="auth-submit" type="submit" disabled={authLoading}>
                {authLoading ? <LoaderCircle size={16} className="spin" /> : authMode === "register" ? "Criar minha conta" : "Entrar com e-mail"}
              </button>
            </form>
            <div className="auth-divider"><span>ou</span></div>
            {googleEnabled ? (
              <a className="google-login" href="/api/auth/google"><GoogleIcon /> Continuar com Google</a>
            ) : (
              <p className="google-unavailable">Login Google indisponível: configure as credenciais OAuth no servidor.</p>
            )}
            <p className="auth-privacy"><ShieldCheck size={13} /> Suas credenciais são armazenadas com segurança.</p>
          </section>
        </div>
      )}
    </main>
  );
}

function CurrencySelect({ value, onChange, exclude }: { value: string; onChange: (value: string) => void; exclude?: string }) {
  const choices = currencies.filter((item) => item.code !== exclude);
  return (
    <div className="currency-select">
      <select value={value} onChange={(event) => onChange(event.target.value)} aria-label="Selecionar moeda">
        {choices.map((item) => <option value={item.code} key={item.code}>{item.code} — {item.name}</option>)}
      </select>
      <span className="select-current"><span>{currency(value).flag}</span><strong>{value}</strong><ChevronDown size={14} /></span>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" transform="scale(.67) translate(12 8)" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94a11.05 11.05 0 0 1-4.8 7.24l7.73 5.99c4.51-4.16 7.11-10.29 7.11-17.7Z" transform="scale(.8) translate(5 5)" />
      <path fill="#FBBC05" d="M10.53 28.59a14.39 14.39 0 0 1 0-9.18l-7.98-6.19a23.89 23.89 0 0 0 0 21.56l7.98-6.19Z" transform="scale(.8) translate(5 5)" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.73-5.99c-2.15 1.45-4.92 2.3-8.17 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" transform="scale(.8) translate(5 5)" />
    </svg>
  );
}

export default App;
