import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Clock3, Footprints, Grid3X3, Play as PlayIcon, RotateCcw, Trophy } from 'lucide-react'
import { ApiError, message, request } from './api'
import type { Game, Session, Size } from './api'
import { clock, isSolved, ordered, replay, slide } from './puzzle'

type Position = { game: Game; moves: number[]; board: number[] }

function restore(game: Game, store: string): Position {
  if (game.status === 'won') return { game, moves: [], board: ordered(game.size) }
  try {
    const draft = JSON.parse(localStorage.getItem(store) || 'null')
    if (game.started_at && draft?.id === game.id && Array.isArray(draft.moves)) {
      const board = replay(game.board, game.size, draft.moves)
      if (board) return { game, moves: draft.moves, board }
    }
  } catch { /* Storage can be unavailable in private browsing. */ }
  return { game, moves: [], board: game.board }
}

function Elapsed({ game }: { game: Game | undefined }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (game?.status !== 'playing' || !game.started_at) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [game?.id, game?.status, game?.started_at])
  return <>{game?.started_at ? clock((game.ended_at ? Date.parse(game.ended_at) : now) - Date.parse(game.started_at)) : '0:00'}</>
}

export function Play({ session, expired, history }: { session: Session; expired: () => void; history: () => void }) {
  const [pos, setPos] = useState<Position | null>(null)
  const [size, setSize] = useState<Size>(3)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [reload, setReload] = useState(0)
  const pendingStart = useRef<{ key: string; size: Size; previous: number } | null>(null)
  const firstMoveRequest = useRef<Promise<boolean> | null>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const lock = useRef(false)
  const store = 'dx-study:puzzle:' + session.user.id
  const game = pos?.game
  const playing = game?.status === 'playing'
  const solvedLocal = !!pos && isSolved(pos.board)
  const boardSize = game?.size ?? size
  const showResult = game?.status === 'won'
  const displayed = pos?.board ?? ordered(size)
  const steps = game?.steps ?? pos?.moves.length ?? 0

  function failure(cause: unknown, syncBoard = false) {
    if (cause instanceof ApiError && cause.status === 401) { expired(); return }
    if (syncBoard || (cause instanceof ApiError && cause.status === 409)) {
      pendingStart.current = null
      setReady(false); setReload(n => n + 1)
    }
    setError(message(cause))
  }

  useEffect(() => {
    const controller = new AbortController()
    request<Game | null>('/games/current', '', undefined, controller.signal).then(g => {
      if (controller.signal.aborted) return
      setPos(g ? restore(g, store) : null)
      if (g) {
        setSize(g.size)
        if (document.activeElement === document.body) boardRef.current?.focus({ preventScroll: true })
      }
      setReady(true)
    }).catch(cause => { if (!controller.signal.aborted) failure(cause) })
    return () => controller.abort()
  }, [store, reload])

  async function start() {
    if (lock.current || !ready) return
    lock.current = true; setBusy(true); setConfirm(false); setError('')
    const previous = playing ? game.id : 0
    try {
      if (firstMoveRequest.current && !await firstMoveRequest.current) return
      let ticket = pendingStart.current
      if (!ticket || ticket.previous !== previous || ticket.size !== size) {
        ticket = { key: crypto.randomUUID(), size, previous }
        pendingStart.current = ticket
      }
      const g = await request<Game>('/games', session.csrf_token, { size, previous_id: previous, start_key: ticket.key })
      pendingStart.current = null
      if (g.status === 'stopped') { setReady(false); setReload(n => n + 1); return }
      setPos(restore(g, store)); setSize(g.size)
      boardRef.current?.focus({ preventScroll: true })
    } catch (cause) { failure(cause) }
    finally { lock.current = false; setBusy(false) }
  }

  async function finish(position: Position) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try {
      if (firstMoveRequest.current && !await firstMoveRequest.current) return
      const g = await request<Game>(`/games/${position.game.id}/finish`, session.csrf_token, { moves: position.moves })
      setPos({ ...position, game: g })
    } catch (cause) { failure(cause) }
    finally { lock.current = false; setBusy(false) }
  }

  async function recordFirstMove(id: number, tile: number) {
    try {
      const g = await request<Game>(`/games/${id}/first-move`, session.csrf_token, { tile })
      setPos(current => current?.game.id === id ? { ...current, game: g } : current)
      return true
    } catch (cause) {
      failure(cause, true)
      return false
    } finally { firstMoveRequest.current = null }
  }

  function move(tile: number) {
    if (!pos || !playing || solvedLocal || !ready || lock.current || confirm) return
    const board = slide(pos.board, game.size, tile)
    if (!board) return
    const moves = [...pos.moves, tile]
    const next = { game, moves, board }
    if (!game.started_at) {
      next.game = { ...game, started_at: new Date().toISOString() }
      firstMoveRequest.current = recordFirstMove(game.id, tile)
    }
    try { localStorage.setItem(store, JSON.stringify({ id: game.id, moves })) } catch { /* Play still works this visit. */ }
    setPos(next)
    if (isSolved(board)) void finish(next)
  }

  function keyboard(event: React.KeyboardEvent) {
    const delta: Record<string, number> = { ArrowUp: boardSize, ArrowDown: -boardSize, ArrowLeft: 1, ArrowRight: -1 }
    if (!(event.key in delta) || !playing) return
    event.preventDefault()
    move(displayed[displayed.indexOf(0) + delta[event.key]])
  }

  return <main className="content">
    <div className="page-title"><h1>数字华容道</h1><p>点击空格旁边的数字，按从小到大排好，最后一格留空。</p></div>
    <div className={'play-layout' + (!game ? ' before-start' : '')}>
      <section className="board-card" aria-label="游戏棋盘">
        <header><span><Grid3X3 size={17} /> {boardSize} × {boardSize}</span><span>{playing ? (game.started_at ? '挑战中' : '首次移动后计时') : showResult ? '已通关' : '目标排列'}</span></header>
        <div ref={boardRef} className={'board size-' + boardSize} aria-label="点击数字，也可聚焦棋盘后使用方向键" tabIndex={0} onKeyDown={keyboard}>
          {displayed.map((tile, i) => tile
            ? <button key={tile} className={'tile' + (tile === i + 1 ? ' placed' : '')} aria-label={`移动数字 ${tile}`}
                disabled={!playing || solvedLocal || busy || !ready || confirm} onClick={() => move(tile)}>{tile}</button>
            : <span className="blank" aria-label="空格" key={0} />)}
        </div>
      </section>
      <section className="controls">
        <h2>挑战设置</h2>
        <fieldset disabled={busy || confirm || !ready}><legend>棋盘阶数</legend>
          <div className="levels">{([3, 4, 5] as const).map(n => <button type="button" key={n} className={size === n ? 'chosen' : ''}
            aria-pressed={size === n} onClick={() => setSize(n)}>{n} 阶</button>)}</div>
        </fieldset>
        {game && <div className="meters"><div><Clock3 size={16} />本局耗时<strong><Elapsed game={game} /></strong></div>
          <div><Footprints size={16} />移动步数<strong>{steps}</strong></div></div>}
        {showResult && <div className="result" role="status"><Trophy size={21} /><span><b>通关成功！</b><small>本局成绩已保存</small></span></div>}
        {error && <p className="error" role="alert">{error}</p>}
        {!ready ? <button className="secondary" disabled={!error} onClick={() => { setError(''); setReload(n => n + 1) }}>{error ? '重新加载棋盘' : '正在加载…'}</button>
          : confirm ? <div className="restart"><p>开始新局后，这一局会记为未通关。</p>
              <button className="primary" onClick={() => void start()}>开始新局</button><button className="secondary" onClick={() => setConfirm(false)}>继续本局</button></div>
          : playing && solvedLocal ? <button className="primary" disabled={busy} onClick={() => pos && void finish(pos)}><Check size={17} />{busy ? '正在保存成绩…' : '保存通关成绩'}</button>
          : <button className="primary" disabled={busy} onClick={() => playing && game.started_at ? setConfirm(true) : void start()}>
              {playing ? <RotateCcw size={17} /> : <PlayIcon size={17} />}{busy ? '正在开始…' : playing ? `重开 ${size} 阶挑战` : `开始 ${size} 阶挑战`}</button>}
        <button className="view-history" onClick={history} disabled={busy}>查看历史成绩 <ArrowRight size={16} /></button>
      </section>
    </div>
  </main>
}
