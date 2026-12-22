import { memo, useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Clock3, Footprints, Grid3X3, Sparkles, Play as PlayIcon, RotateCcw, Trophy } from 'lucide-react'
import { ApiError, games, message, request } from './api'
import type { Game, GameKind, Session, Size } from './api'
import { clock, isSolved, ordered, placedCount, slide } from './puzzle'
import { createMoveLog } from './moveLog'
import { SudokuBoard } from './SudokuBoard'
import { boxSize, sudokuMove, sudokuPreview, sudokuSolved } from './sudoku'

type Position = { game: Game; steps: number; board: number[] }

const NumberTile = memo(function NumberTile({ tile, placed, disabled }: { tile: number; placed: boolean; disabled: boolean }) {
  return <button className={'tile' + (placed ? ' placed' : '')} value={tile} aria-label={`移动数字 ${tile}`} disabled={disabled}>{tile}</button>
})

const Elapsed = memo(function Elapsed({ game }: { game: Game | undefined }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (game?.status !== 'playing' || !game.started_at) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [game?.id, game?.status, game?.started_at])
  return <>{game?.started_at ? clock((game.ended_at ? Date.parse(game.ended_at) : now) - Date.parse(game.started_at)) : '0:00'}</>
})

function readBest(key: string) {
  try {
    const value = Number(localStorage.getItem(key))
    return Number.isFinite(value) && value > 0 ? value : null
  } catch { return null }
}

// 仅记录本浏览器中由服务器确认的个人成绩，按账号和棋盘阶数隔离。
const PersonalBest = memo(function PersonalBest({ store, game, size }: { store: string; game?: Game; size: Size }) {
  const key = store + ':best:' + size
  const [best, setBest] = useState(() => readBest(key))
  useEffect(() => {
    if (game?.status !== 'won' || !game.started_at || !game.ended_at || game.size !== size) return
    const elapsed = Date.parse(game.ended_at) - Date.parse(game.started_at)
    if (!(elapsed > 0)) return
    const previous = readBest(key)
    setBest(value => Math.min(value ?? elapsed, previous ?? elapsed, elapsed))
    if (previous !== null && previous <= elapsed) return
    try { localStorage.setItem(key, String(elapsed)) } catch { /* 本次仍显示成绩 */ }
  }, [key, size, game])
  return <div className="best"><Trophy size={17} />{size} 阶本机最佳 <strong>{best === null ? '—' : clock(best)}</strong></div>
})

export function Play({ kind, session, expired, history }: { kind: GameKind; session: Session; expired: () => void; history: () => void }) {
  const sudoku = kind === 'sudoku'
  const path = games[kind].prefix + '/games'
  const [pos, setPos] = useState<Position | null>(null)
  const [size, setSize] = useState<Size>(sudoku ? 9 : 3)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [reload, setReload] = useState(0)
  const pendingStart = useRef<{ key: string; size: Size; previous: number } | null>(null)
  const firstMoveRequest = useRef<Promise<boolean> | null>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const lock = useRef(false)
  const store = `dx-study:${kind}:${session.user.id}`
  const [log] = useState(() => createMoveLog(store, undefined, kind))
  const game = pos?.game
  const playing = game?.status === 'playing'
  const boardSize = game?.size ?? size
  const solved = (board: number[]) => sudoku ? sudokuSolved(board, boardSize) : isSolved(board)
  const solvedLocal = !!pos && solved(pos.board)
  const showResult = game?.status === 'won'
  const displayed = pos?.board ?? (sudoku ? sudokuPreview(size) : ordered(size))
  const steps = game?.steps ?? pos?.steps ?? 0

  function failure(cause: unknown, syncBoard = false) {
    if (cause instanceof ApiError && cause.status === 401) { expired(); return }
    if (syncBoard || (cause instanceof ApiError && cause.status === 409)) {
      pendingStart.current = null
      setPos(null)
      setReady(false); setReload(n => n + 1)
    }
    setError(message(cause))
  }

  useEffect(() => {
    const saveHidden = () => { if (document.hidden) log.flush() }
    window.addEventListener('pagehide', log.flush)
    document.addEventListener('visibilitychange', saveHidden)
    return () => {
      window.removeEventListener('pagehide', log.flush)
      document.removeEventListener('visibilitychange', saveHidden)
      log.flush()
    }
  }, [log])

  useEffect(() => {
    const controller = new AbortController()
    request<Game | null>(path + '/current', '', undefined, controller.signal).then(g => {
      if (controller.signal.aborted) return
      setPos(g ? log.restore(g) : null)
      if (g) {
        setSize(g.size)
        if (document.activeElement === document.body) boardRef.current?.focus({ preventScroll: true })
      }
      setReady(true)
    }).catch(cause => { if (!controller.signal.aborted) failure(cause) })
    return () => controller.abort()
  }, [log, path, reload])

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
      const g = await request<Game>(path, session.csrf_token, { size, previous_id: previous, start_key: ticket.key })
      pendingStart.current = null
      if (g.status === 'stopped') { setReady(false); setReload(n => n + 1); return }
      setPos(log.restore(g)); setSize(g.size)
      boardRef.current?.focus({ preventScroll: true })
    } catch (cause) { failure(cause) }
    finally { lock.current = false; setBusy(false) }
  }

  async function finish(position: Position) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try {
      if (firstMoveRequest.current && !await firstMoveRequest.current) return
      const g = await request<Game>(`${path}/${position.game.id}/finish`, session.csrf_token, { moves: log.moves })
      setPos({ ...position, game: g })
    } catch (cause) { failure(cause) }
    finally { lock.current = false; setBusy(false) }
  }

  async function recordFirstMove(id: number, tile: number) {
    try {
      const g = await request<Game>(`${path}/${id}/first-move`, session.csrf_token, { tile })
      setPos(current => current?.game.id === id ? { ...current, game: g } : current)
      return true
    } catch (cause) {
      failure(cause, true)
      return false
    } finally { firstMoveRequest.current = null }
  }

  function move(tile: number) {
    if (!pos || !playing || solvedLocal || !ready || lock.current || confirm) return
    const board = sudoku ? sudokuMove(game.board, pos.board, game.size, tile) : slide(pos.board, game.size, tile)
    if (!board) return
    const complete = solved(board)
    const next = { game, steps: log.append(tile, complete), board }
    if (!game.started_at) {
      next.game = { ...game, started_at: new Date().toISOString() }
      firstMoveRequest.current = recordFirstMove(game.id, tile)
    }
    setPos(next)
    if (complete) void finish(next)
  }

  function keyboard(event: React.KeyboardEvent) {
    const delta: Record<string, number> = { ArrowUp: boardSize, ArrowDown: -boardSize, ArrowLeft: 1, ArrowRight: -1 }
    if (!(event.key in delta) || !playing) return
    event.preventDefault()
    move(displayed[displayed.indexOf(0) + delta[event.key]])
  }

  const bestSize = playing || showResult ? boardSize : size
  const total = sudoku ? (game?.board ?? displayed).filter(n => !n).length : displayed.length - 1
  const count = sudoku ? total - displayed.filter(n => !n).length : placedCount(displayed)
  const disabled = !playing || solvedLocal || busy || !ready || confirm
  const box = boxSize(boardSize)
  const previewLabel = sudoku ? '示例棋盘' : '目标排列'
  const restartLabel = sudoku ? '换一道题' : `重开 ${size} 阶挑战`
  const startLabel = playing && boardSize === size ? restartLabel : `开始 ${size} 阶挑战`
  return <main className={'content playground' + (sudoku ? ' sudoku-play' : '')}>
    <div className="play-layout">
      <section className="board-card" aria-label="游戏棋盘">
        <header><span><Grid3X3 size={16} />{boardSize} × {boardSize}</span>
          <span>{playing ? (game.started_at ? '挑战中' : '第一步开始计时') : showResult ? '已通关' : previewLabel}</span>
        </header>
        {sudoku ? <SudokuBoard key={game?.id ?? 'preview'} board={displayed} clues={game?.board ?? displayed} size={boardSize}
          playing={playing} disabled={disabled} move={move} moves={log.moves} />
        : <div ref={boardRef} className={'board size-' + boardSize} aria-label="点击数字，也可聚焦棋盘后使用方向键" tabIndex={0} onKeyDown={keyboard}
          onClick={e => { if (e.target instanceof HTMLButtonElement) move(Number(e.target.value)) }}>
          {displayed.map((tile, i) => tile
            ? <NumberTile key={tile} tile={tile} placed={tile === i + 1} disabled={disabled} />
            : <span className="blank" aria-label="空格" key={0} />)}
        </div>}
        {game && <div className="progress">
          <progress aria-label={sudoku ? '数独填写进度' : '数字归位进度'} value={count} max={total} />
          <span>{sudoku ? '已填写' : '已归位'} <b>{count}</b> / {total}</span>
        </div>}
      </section>
      <section className="controls">
        <div className="game-title">
          <h1>{games[kind].title} <Sparkles aria-hidden="true" /></h1>
          <p>{sudoku ? `每行、每列和每个 ${box.rows} × ${box.cols} 宫内，1～${boardSize} 各填一次。` : '移动空格旁的数字，从小到大排好，右下角留空。'}</p>
        </div>
        <fieldset disabled={busy || confirm || !ready}><legend>{game ? '下一局阶数' : '棋盘阶数'}</legend>
          <div className="levels">{games[kind].sizes.map(n => <button type="button" key={n} className={size === n ? 'chosen' : ''}
            aria-pressed={size === n} onClick={() => setSize(n)}>{sudoku ? `${n} × ${n}` : `${n} 阶`}</button>)}</div>
        </fieldset>
        <div className="meters">
          <div><Clock3 size={16} />本局用时<strong><Elapsed game={game} /></strong></div>
          <div><Footprints size={16} />{sudoku ? '操作步数' : '移动步数'}<strong>{steps}</strong></div>
        </div>
        <PersonalBest key={bestSize} store={store} game={game} size={bestSize} />
        {showResult && <div className="result" role="status"><Trophy size={21} /><span><b>通关成功！</b><small>{boardSize} 阶 · {steps} 步，成绩已保存</small></span></div>}
        {error && <p className="error" role="alert">{error}</p>}
        {!ready ? <button className="secondary" disabled={!error} onClick={() => { setError(''); setReload(n => n + 1) }}>{error ? '重新加载棋盘' : '正在加载…'}</button>
          : confirm ? <div className="restart"><p>开始新局后，这一局会记为未通关。</p>
              <button className="primary" onClick={() => void start()}>开始新局</button><button className="secondary" onClick={() => setConfirm(false)}>继续本局</button></div>
          : playing && solvedLocal ? <button className="primary" disabled={busy} onClick={() => pos && void finish(pos)}><Check size={17} />{busy ? '正在保存成绩…' : '保存通关成绩'}</button>
          : <button className="primary" disabled={busy} onClick={() => playing && game.started_at ? setConfirm(true) : void start()}>
              {playing ? <RotateCcw size={17} /> : <PlayIcon size={17} />}{busy ? '正在开始…' : startLabel}</button>}
        <button className="view-history" onClick={history} disabled={busy}>查看历史成绩 <ArrowRight size={16} /></button>
      </section>
    </div>
  </main>
}
