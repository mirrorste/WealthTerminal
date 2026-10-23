/**
 * 敏感字段掩码：保险保单号等仅保留后 4 位（统筹者裁决）
 *
 * 约定：固定 4 位星号前缀 + 后 4 位，形如 `****6789`。
 * 不按原长度补星号，避免通过长度反推原始位数。
 * 该口径由 verify-m3.ts 断言（编号 WP-14）。
 */
export function maskSensitive(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length <= 4) return trimmed;
  return `****${trimmed.slice(-4)}`;
}

/** 判断字符串是否已是掩码后的形态（避免二次掩码把 **** 吃掉） */
export function isMasked(value: string | null | undefined): boolean {
  return Boolean(value && String(value).startsWith("****"));
}