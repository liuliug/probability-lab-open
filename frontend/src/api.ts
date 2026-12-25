export const BASE = "/probability";
let csrf = "";
export async function sessionStatus() {
  const r = await fetch(BASE + "/api/auth", { cache: "no-store" });
  if (!r.ok) throw new Error("无法连接学习平台，请稍后重试。");
  const data = await r.json();
  csrf = data.csrf;
  return data;
}
export async function apiFetch(url: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  if (
    options.method &&
    !["GET", "HEAD"].includes(options.method.toUpperCase())
  ) {
    if (!csrf) await sessionStatus();
    headers.set("X-CSRF-Token", csrf);
  }
  return fetch(url.startsWith("/api/") ? BASE + url : url, {
    ...options,
    headers,
    credentials: "same-origin",
  });
}
export function updateCsrf(value: string) {
  csrf = value;
}
