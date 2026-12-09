import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, Blocks } from 'lucide-react'
import { message, request } from './api'
import type { Session } from './api'

export function Brand() {
  return <div className="brand"><span className="brand-icon"><Blocks size={23} /></span><span>Dx <strong>Study</strong></span></div>
}

export function Login({ onLogin }: { onLogin: (session: Session) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    try { onLogin(await request<Session>('/login', '', { username: username.trim(), password })) }
    catch (cause) { setError(message(cause)) }
    finally { setBusy(false) }
  }

  return <div className="login-layout">
    <section className="login-art">
      <Brand />
      <div className="art-copy"><h1>数字华容道</h1><p>移动方块，把打乱的数字排回原位。</p></div>
      <div className="toy-shadow" aria-hidden="true"><div className="toy-board">
        {[1, 2, 3, 4, 5, 6, 7, 0, 8].map(n => <span key={n} className={n === 0 ? 'hole' : n === 8 ? 'gold' : ''}>{n || ''}</span>)}
      </div></div>
    </section>
    <main className="login-main">
      <div className="mobile-brand"><Brand /></div>
      <form className="login-form" onSubmit={submit}>
        <h2>欢迎回来</h2><p>登录学习空间，开始挑战或查看成绩。</p>
        <label htmlFor="username">账号</label>
        <input id="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={64}
          placeholder="请输入账号" value={username} onChange={e => setUsername(e.target.value)} disabled={busy} />
        <label htmlFor="password">密码</label>
        <div className="password"><input id="password" type={visible ? 'text' : 'password'} autoComplete="current-password" required
          placeholder="请输入密码" value={password} onChange={e => setPassword(e.target.value)} disabled={busy} />
          <button type="button" className="eye" aria-label={visible ? '隐藏密码' : '显示密码'} onClick={() => setVisible(!visible)}>
            {visible ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary login-submit" disabled={busy || !username.trim() || !password}>{busy ? '正在登录…' : '登录'}<ArrowRight size={18} /></button>
      </form>
    </main>
  </div>
}
