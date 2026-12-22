import type { Game, GameKind } from './api'
import { ordered, replay } from './puzzle.ts'
import { replaySudoku, sudokuSolution } from './sudoku.ts'

const chunkSize = 128
const saveDelay = 150

// 只改写当前分段。换局复用同一账号的存储槽，按对局 ID 隔离旧段。
export function createMoveLog(store: string, storage?: Pick<Storage, 'getItem' | 'setItem'>, kind: GameKind = 'puzzle') {
  let id: number
  let moves: number[] = []
  let chunk = 0
  let offset = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let dirty = false
  const key = () => chunk === 0 ? store : store + ':' + chunk

  function advance() {
    chunk++
    offset = moves.length
  }

  function flush() {
    clearTimeout(timer)
    timer = undefined
    if (!dirty) return
    dirty = false
    try {
      const value = JSON.stringify({ id, moves: moves.slice(offset) })
      const db = storage ?? localStorage
      db.setItem(key(), value)
    } catch { /* 存储不可用时仍可在内存中完成本局。 */ }
    if (moves.length - offset >= chunkSize) advance()
  }

  function restore(game: Game) {
    flush()
    id = game.id
    moves = []
    chunk = offset = 0
    let board = game.board
    if (game.status === 'won') board = kind === 'sudoku' ? sudokuSolution(game.board, game.size) : ordered(game.size)
    if (game.status === 'playing' && game.started_at) {
      try {
        const db = storage ?? localStorage
        for (;;) {
          const saved = JSON.parse(db.getItem(key()) || 'null')
          if (saved?.id !== id || !Array.isArray(saved.moves)) break
          const next = kind === 'sudoku'
            ? replaySudoku(game.board, board, game.size, saved.moves)
            : replay(board, game.size, saved.moves)
          if (!next) break
          board = next
          for (const tile of saved.moves) moves.push(tile)
          if (saved.moves.length < chunkSize) break
          advance()
        }
      } catch { /* 保留已验证的分段。 */ }
    }
    return { game, board, steps: moves.length }
  }

  function append(tile: number, solved: boolean) {
    moves.push(tile)
    dirty = true
    if (moves.length === 1 || moves.length - offset === chunkSize || solved) flush()
    else if (!timer) timer = setTimeout(flush, saveDelay)
    return moves.length
  }

  return { restore, append, flush, get moves() { return moves } }
}
