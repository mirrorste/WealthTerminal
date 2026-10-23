/**
 * 自验脚本的 HTTP 客户端（M2 质检 P2-2 修复配套）
 *
 * 背景：原 verify-m2 的「修改转账金额」用例直接用 prisma 复刻了一遍更新逻辑，
 * 实际没有触达 PUT /api/transfer 端点，端点本身若损坏测试依然会通过。
 *
 * 本客户端让自验脚本真正走 HTTP：
 *   1. 等待应用在 BASE_URL 可用；
 *   2. POST /api/auth 登录并保存 session cookie；
 *   3. 后续所有用例都用带 cookie 的真实 fetch 调用端点。
 *
 * 认证无法在进程内伪造（getSession 依赖 next/headers 的请求上下文），
 * 因此「走 API」必须走真实 HTTP，这也是本脚本存在的原因。
 */

const BASE_URL = process.env.VERIFY_BASE_URL || "http://127.0.0.1:3100";

let sessionCookie = "";

export function getBaseUrl() {
  return BASE_URL;
}

/** 轮询等待服务就绪 */
export async function waitForServer(maxWaitMs = 60000): Promise<boolean> {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE_URL}/api/auth`, {
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) return true;
    } catch {
      // 服务未就绪，继续等待
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

/** 登录并保存 session cookie */
export async function login(password = "test123"): Promise<boolean> {
  const res = await fetch(`${BASE_URL}/api/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "login", password }),
  });
  if (!res.ok) return false;

  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) return false;
  sessionCookie = setCookie.split(";")[0];
  return true;
}

export function isLoggedIn() {
  return Boolean(sessionCookie);
}

export function getSessionCookie() {
  return sessionCookie;
}

export interface ApiResponse<T = any> {
  status: number;
  ok: boolean;
  body: T;
}

/** 调用真实 API 端点（带登录态） */
export async function api<T = any>(
  method: string,
  path: string,
  body?: unknown
): Promise<ApiResponse<T>> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(sessionCookie ? { Cookie: sessionCookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });

  let parsed: any = null;
  const text = await res.text();
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text };
    }
  }
  return { status: res.status, ok: res.ok, body: parsed };
}