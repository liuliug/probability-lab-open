import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  ArrowRight,
  ShieldCheck,
  X,
  LogIn,
  Copy,
} from "lucide-react";
import Home from "./App";
import { apiFetch, sessionStatus, updateCsrf } from "./api";
import "katex/dist/katex.min.css";
import "./styles.css";
type User = { username: string };
function Platform() {
  const [user, setUser] = useState<User | null>(null),
    [ready, setReady] = useState(false),
    [showAuth, setShowAuth] = useState(false),
    [mode, setMode] = useState<"login" | "register" | "recover">("login");
  const [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [recovery, setRecovery] = useState(""),
    [newCode, setNewCode] = useState(""),
    [savedCode, setSavedCode] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    sessionStatus()
      .then((data) => {
        setUser(data.user);
      })
      .catch((e) => setError(e.message))
      .finally(() => setReady(true));
  }, []);
  async function authenticate(e: React.FormEvent) {
    e.preventDefault();
    if (mode !== "login" && password !== confirm) {
      setError("两次输入的密码不一致。");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await apiFetch("/api/auth/" + mode, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, recoveryCode: recovery }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      updateCsrf(data.csrf);
      setUser(data.user);
      setPassword("");
      setConfirm("");
      setRecovery("");
      setRevision((v) => v + 1);
      if (data.recoveryCode) {
        setNewCode(data.recoveryCode);
        setSavedCode(false);
      } else setShowAuth(false);
    } catch (e: any) {
      setError(e.message || "登录失败，请稍后重试。");
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    setBusy(true);
    try {
      const r = await apiFetch("/api/auth/logout", { method: "POST" });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      updateCsrf(data.csrf);
      setUser(null);
      setNewCode("");
      setRevision((v) => v + 1);
      setMode("login");
      setShowAuth(true);
    } catch (e: any) {
      setError(e.message);
      setShowAuth(true);
    } finally {
      setBusy(false);
    }
  }
  if (!ready) return <div className="auth-loading">正在打开学习平台…</div>;
  return (
    <>
      <Home
        key={revision}
        user={user}
        onLogout={logout}
        onAuth={() => {
          setShowAuth(true);
          setError("");
        }}
      />
      {showAuth && (
        <div className="auth-backdrop">
          <section className="auth-card">
            <button
              className="icon-button auth-close"
              aria-label="先浏览题库"
              onClick={() => setShowAuth(false)}
            >
              <X size={19} />
            </button>
            <div className="auth-emblem">
              <BookOpen size={29} />
            </div>
            <div className="eyebrow">开放学习 · 概率论与数理统计</div>
            <h1>概率研习室</h1>
            <p className="auth-intro">把做错的地方，变成下一次的得分点。</p>
            {newCode ? (
              <>
                <h2>请保存你的账号恢复码</h2>
                <p className="muted">
                  忘记密码时，可用用户名和恢复码重设密码。此码只显示一次，重设后会换新。请保存在安全的位置，不要发给别人。
                </p>
                <code className="recovery-code">{newCode}</code>
                <button
                  className="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(newCode);
                    } catch {
                      setError("无法自动复制，请手动保存上方恢复码。");
                    }
                  }}
                >
                  <Copy size={15} />
                  复制恢复码
                </button>
                <label className="recovery-saved">
                  <input
                    type="checkbox"
                    checked={savedCode}
                    onChange={(e) => setSavedCode(e.target.checked)}
                  />
                  我已保存用户名和恢复码
                </label>
                <button
                  className="button primary auth-submit"
                  disabled={!savedCode}
                  onClick={() => {
                    setNewCode("");
                    setShowAuth(false);
                  }}
                >
                  开始学习
                  <ArrowRight size={16} />
                </button>
              </>
            ) : (
              <>
                <div className="auth-tabs">
                  <button
                    className={mode === "login" ? "active" : ""}
                    onClick={() => {
                      setMode("login");
                      setError("");
                    }}
                  >
                    账号登录
                  </button>
                  <button
                    className={mode === "register" ? "active" : ""}
                    onClick={() => {
                      setMode("register");
                      setError("");
                    }}
                  >
                    注册学习账号
                  </button>
                </div>
                {mode === "recover" && <h2>使用恢复码重设密码</h2>}
                <form onSubmit={authenticate}>
                  <label className="field">
                    <span>用户名</span>
                    <input
                      name="username"
                      autoComplete="username"
                      required
                      pattern="[A-Za-z0-9_]{3,30}"
                      maxLength={30}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="3—30位英文字母、数字或下划线"
                    />
                  </label>
                  {mode === "recover" && (
                    <label className="field">
                      <span>账号恢复码</span>
                      <input
                        name="recovery"
                        type="password"
                        autoComplete="off"
                        required
                        value={recovery}
                        onChange={(e) => setRecovery(e.target.value)}
                      />
                    </label>
                  )}
                  <label className="field">
                    <span>{mode === "recover" ? "新密码" : "密码"}</span>
                    <input
                      name="password"
                      type="password"
                      autoComplete={
                        mode === "login" ? "current-password" : "new-password"
                      }
                      required
                      minLength={mode === "login" ? 1 : 10}
                      maxLength={128}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === "login"
                          ? "输入你的密码"
                          : "至少10位，可使用密码管理器生成"
                      }
                    />
                  </label>
                  {mode !== "login" && (
                    <label className="field">
                      <span>再次输入密码</span>
                      <input
                        name="confirm"
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={10}
                        maxLength={128}
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                      />
                    </label>
                  )}
                  {error && (
                    <div className="auth-error" role="alert">
                      {error}
                    </div>
                  )}
                  <button
                    className="button primary auth-submit"
                    disabled={busy}
                    type="submit"
                  >
                    {busy
                      ? "正在处理…"
                      : mode === "login"
                        ? "登录并继续学习"
                        : mode === "register"
                          ? "创建学习账号"
                          : "重设密码并登录"}
                    <LogIn size={16} />
                  </button>
                </form>
                <div className="auth-help">
                  <button
                    onClick={() => {
                      setMode(mode === "recover" ? "login" : "recover");
                      setError("");
                    }}
                  >
                    {mode === "recover" ? "返回登录" : "忘记密码？使用恢复码"}
                  </button>
                  <button onClick={() => setShowAuth(false)}>先浏览题库</button>
                </div>
                <div className="auth-privacy">
                  <ShieldCheck size={16} />
                  <p>
                    刷题记录、错题和熟悉状态按账号独立保存。这里的学习账号与
                    PythonAnywhere 托管账号、ChatGPT 账号无关。
                  </p>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Platform />);
