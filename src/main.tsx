import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ChartNoAxesColumn, Grid2X2, Grid3X3, LogOut } from 'lucide-react'
import { ApiError, message, request } from './api'
import type { GameKind, Session } from './api'
import { Login, Brand } from './Login'
import { Play } from './Play'
import { History } from './History'
import './styles.css'

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [tab, setTab] = useState<'play' | 'history'>('play')
  const [kind, setKind] = useState<GameKind>(() => location.hash === '#sudoku' ? 'sudoku' : 'puzzle')

  function play(next: GameKind) {
    setKind(next)
    setTab('play')
    window.history.replaceState(null, '', location.pathname + location.search + (next === 'sudoku' ? '#sudoku' : ''))
  }

  useEffect(() => {
    const controller = new AbortController()
    request<Session>('/session', '', undefined, controller.signal).then(value => {
      if (!controller.signal.aborted) { setSession(value); setLoaded(true) }
    }).catch(cause => {
      if (controller.signal.aborted) return
      if (cause instanceof ApiError && cause.status === 401) setLoaded(true)
      else setError(message(cause))
    })
    return () => controller.abort()
  }, [retry])

  function expired() { setSession(null); setTab('play'); setError('') }
  async function logout() {
    try { await request<void>('/logout', session?.csrf_token, {}); expired() }
    catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) expired()
      else setError(message(cause))
    }
  }

  if (!loaded) return <main className="splash"><Brand /><p role="status">{error || '正在打开学习空间…'}</p>
    {error && <button className="secondary" onClick={() => { setError(''); setRetry(n => n + 1) }}>重试</button>}</main>
  if (!session) return <Login onLogin={s => { setSession(s); setTab('play') }} />
  return <><header className="topbar"><div className="top-inner"><Brand />
    <nav aria-label="学习导航">
      <button aria-current={tab === 'play' && kind === 'puzzle' ? 'page' : undefined} onClick={() => play('puzzle')}><Grid2X2 />数字华容道</button>
      <button aria-current={tab === 'play' && kind === 'sudoku' ? 'page' : undefined} onClick={() => play('sudoku')}><Grid3X3 />数独</button>
      <button aria-current={tab === 'history' ? 'page' : undefined} onClick={() => setTab('history')}><ChartNoAxesColumn />历史成绩</button></nav>
    <div className="account"><span>{session.user.username}<small>{session.user.role === 'admin' ? '管理员' : '学员'}</small></span>
      <button title="退出登录" aria-label="退出登录" onClick={() => void logout()}><LogOut size={18} /></button></div>
  </div></header>
  {error && <p className="error content" role="alert">{error}</p>}
  {tab === 'play' ? <Play key={session.user.id + kind} kind={kind} session={session} expired={expired} history={() => setTab('history')} />
    : <History initialKind={kind} session={session} expired={expired} />}
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
