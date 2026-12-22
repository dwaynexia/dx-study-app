export const games = {
  puzzle: { title: '数字华容道', sizes: [3, 4, 5], prefix: '' },
  sudoku: { title: '数独', sizes: [4, 6, 9], prefix: '/sudoku' },
} as const
export type GameKind = keyof typeof games
export type Size = (typeof games)[GameKind]['sizes'][number]
export type Status = 'playing' | 'won' | 'stopped'
export interface Session {
  user: { id: number; username: string; role: 'viewer' | 'admin' }
  csrf_token: string
  timezone: string
}
export interface Game {
  id: number; size: Size; board: number[]; status: Status
  started_at: string | null; ended_at: string | null; steps: number | null
}
export interface HistoryPage {
  stats: { started: number; won: number; average_ms: number | null } | null
  items: (Omit<Game, 'board' | 'started_at'> & { username: string; started_at: string })[]
  next_before: number | null
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

export async function request<T>(path: string, csrf = '', body?: unknown, signal?: AbortSignal): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' })
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  if (csrf) headers.set('X-CSRF-Token', csrf)
  const response = await fetch('/study-api' + path, {
    method: body === undefined ? 'GET' : 'POST', signal, headers, credentials: 'same-origin',
    body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store',
  })
  if (!response.ok) {
    const error = await response.json().catch(() => null)
    throw new ApiError(response.status, error?.error || `请求失败（${response.status}）`)
  }
  return response.status === 204 ? undefined as T : response.json()
}

export function message(error: unknown) {
  return error instanceof ApiError ? error.message : '连接失败，请检查网络后重试。'
}
