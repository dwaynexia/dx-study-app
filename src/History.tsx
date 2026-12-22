import { useEffect, useMemo, useState } from 'react'
import { Clock3, Flag, Trophy } from 'lucide-react'
import { ApiError, games, message, request } from './api'
import type { GameKind, Session, HistoryPage, Status } from './api'
import { clock, winRate } from './puzzle'

const statusText: Record<Status,string> = { won: '已通关', playing: '进行中', stopped: '未通关' }

export function History({ initialKind, session, expired }: { initialKind: GameKind; session: Session; expired: () => void }) {
  const [kind, setKind] = useState(initialKind)
  const [scope, setScope] = useState('mine')
  const [size, setSize] = useState('')
  const [name, setName] = useState('')
  const [filter, setFilter] = useState('')
  // null 表示刚进入或切换筛选。翻回第一页时游标为空数组，仍复用已加载的汇总。
  const [cursors, setCursors] = useState<number[] | null>(null)
  const [stats, setStats] = useState<HistoryPage['stats']>(null)
  const [page, setPage] = useState<HistoryPage | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const before = cursors?.at(-1)
  const summary = cursors === null
  const format = useMemo(() => new Intl.DateTimeFormat('zh-CN', { timeZone: session.timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }), [session.timezone])

  useEffect(() => {
    const controller = new AbortController()
    const query = new URLSearchParams()
    if (summary) query.set('summary', '1')
    if (size) query.set('size', size)
    if (before) query.set('before', String(before))
    if (scope === 'all' && filter) query.set('username', filter)
    setPage(null); setError('')
    const path = games[kind].prefix + (scope === 'all' ? '/admin/history?' : '/history?')
    request<HistoryPage>(path + query, '', undefined, controller.signal)
      .then(data => {
        if (controller.signal.aborted) return
        if (summary) setStats(data.stats)
        setPage(data)
      })
      .catch(cause => {
        if (controller.signal.aborted) return
        if (cause instanceof ApiError && cause.status === 401) expired()
        else setError(message(cause))
      })
    return () => controller.abort()
  }, [kind, size, scope, filter, before, summary, retry, expired])

  function resetPages() {
    setCursors(null)
    setRetry(n => n + 1)
    setStats(null)
    setPage(null)
  }

  return <main className="content">
    <div className="page-title"><h1>历史成绩</h1><p>通关率 = 已通关局数 ÷ 已开始局数。平均耗时按已通关对局计算。</p></div>
    <div className="filters">
      <label>游戏<select value={kind} onChange={e => { setKind(e.target.value as GameKind); setSize(''); resetPages() }}>
        <option value="puzzle">数字华容道</option><option value="sudoku">数独</option></select></label>
      {session.user.role === 'admin' && <label>成绩范围<select value={scope} onChange={e => { setScope(e.target.value); resetPages() }}>
        <option value="mine">我的成绩</option><option value="all">所有人的成绩</option></select></label>}
      <label>棋盘阶数<select value={size} onChange={e => { setSize(e.target.value); resetPages() }}>
        <option value="">全部阶数</option>{games[kind].sizes.map(n => <option key={n} value={n}>{n} 阶</option>)}</select></label>
      {scope === 'all' && <form onSubmit={e => { e.preventDefault(); setFilter(name.trim()); resetPages() }}>
        <label>学习账号<input value={name} onChange={e => setName(e.target.value)} placeholder="全部账号" maxLength={64} /></label><button className="secondary">查询</button></form>}
    </div>
    {stats && <div className="stats">
      <div><Trophy /><span>历史通关率</span><strong>{winRate(stats.won, stats.started)}</strong></div>
      <div><Flag /><span>通关 / 开始局数</span><strong>{stats.won} / {stats.started}</strong></div>
      <div><Clock3 /><span>平均通关耗时</span><strong>{stats.average_ms === null ? '—' : clock(stats.average_ms)}</strong></div>
    </div>}
    {error ? <div role="alert"><p className="error">{error}</p><button className="secondary" onClick={() => setRetry(n => n + 1)}>重新加载</button></div>
      : !page ? <p role="status">正在读取成绩…</p> :
      <section className="records"><h2>对局记录</h2>
        {page.items.length === 0 ? <p>还没有符合条件的对局。</p> : <div className="table-scroll"><table><thead><tr>
          <th>开始时间</th>{scope === 'all' && <th>账号</th>}<th>棋盘</th><th>结果</th><th>耗时</th><th>通关步数</th>
        </tr></thead><tbody>{page.items.map(g => <tr key={g.id}><td>{format.format(new Date(g.started_at))}</td>
          {scope === 'all' && <td>{g.username}</td>}<td>{g.size} 阶</td><td><span className={'status ' + g.status}>{statusText[g.status]}</span></td>
          <td>{g.ended_at ? clock(Date.parse(g.ended_at) - Date.parse(g.started_at)) : '—'}</td><td>{g.steps ?? '—'}</td></tr>)}</tbody></table></div>}
        {(before || page.next_before) && <div className="paging"><button className="secondary" disabled={!before} onClick={() => setCursors((cursors ?? []).slice(0, -1))}>上一页</button>
          <button className="secondary" disabled={!page.next_before} onClick={() => page.next_before && setCursors([...(cursors ?? []), page.next_before])}>下一页</button></div>}
      </section>
    }
  </main>
}
