import { googleCompletePath } from '../sync/GoogleCallback'

export const REFRESH_KEY = 'astral.refreshToken'

export function readRefreshToken(): string | null {
  try {
    const value = window.sessionStorage.getItem(REFRESH_KEY)?.trim()
    return value || null
  } catch {
    return null
  }
}

export function writeRefreshToken(token: string): void {
  try {
    const value = token.trim()
    if (value) window.sessionStorage.setItem(REFRESH_KEY, value)
    else window.sessionStorage.removeItem(REFRESH_KEY)
  } catch {
    // Trình duyệt chặn sessionStorage -> vẫn giữ phiên trong bộ nhớ.
  }
}

export function clearRefreshToken(): void {
  try {
    window.sessionStorage.removeItem(REFRESH_KEY)
  } catch {
    // Bỏ qua khi không truy cập được sessionStorage.
  }
}

export function isGoogleCallbackRoute(pathname: string, search: string): boolean {
  if (pathname === googleCompletePath) return true
  if (pathname !== '/sync' && pathname !== '/profile') return false
  const params = new URLSearchParams(search)
  return params.has('code') || params.has('error')
}
