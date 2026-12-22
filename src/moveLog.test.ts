import assert from 'node:assert/strict'
import test from 'node:test'
import { createMoveLog } from './moveLog.ts'
import type { Game } from './api.ts'
import { ordered, replay } from './puzzle.ts'

const game: Game = {
  id: 6, size: 3, board: [1,2,3,4,5,6,0,7,8], status: 'playing',
  started_at: '2026-12-14T02:00:00Z', ended_at: null, steps: null,
}

function memory() {
  const values = new Map<string, string>()
  const writes: number[] = []
  return {
    writes, values,
    getItem(key: string) { return values.get(key) ?? null },
    setItem(key: string, value: string) {
      values.set(key, value)
      writes.push(JSON.parse(value).moves.length)
    },
  }
}

test('长局快速移动只写首步、完整分段和离开时的尾段，恢复后能提交全部步骤', () => {
  const db = memory()
  const log = createMoveLog('user', db)
  log.restore({ ...game, started_at: null })
  for (let i = 0; i < 1000; i++) assert.equal(log.append(7, false), i + 1)
  log.flush()
  log.flush()
  assert.deepEqual(db.writes, [1, ...Array(7).fill(128), 104])
  const resumed = createMoveLog('user', db)
  assert.deepEqual(resumed.restore(game), { game, board: game.board, steps: 1000 })
  resumed.append(7, false)
  resumed.append(8, true)
  assert.equal(resumed.moves.length, 1002)
  assert.deepEqual(replay(game.board, game.size, resumed.moves), ordered(3))
  assert.deepEqual(createMoveLog('user', db).restore(game).board, ordered(3))
})

test('整段边界续玩，换局、换账号和未开始的对局不会串用草稿', () => {
  const db = memory()
  const log = createMoveLog('user', db)
  log.restore(game)
  for (let i = 0; i < 128; i++) log.append(7, false)
  assert.equal(log.restore(game).steps, 128)
  log.append(7, false)
  assert.equal(log.restore(game).steps, 129)
  assert.equal(createMoveLog('other', db).restore(game).steps, 0)
  assert.equal(log.restore({ ...game, started_at: null }).steps, 0)
  const next = { ...game, id: 7 }
  assert.equal(log.restore(next).steps, 0)
  for (let i = 0; i < 128; i++) log.append(7, false)
  assert.equal(log.restore(next).steps, 128)
  db.values.set('user:1', 'invalid')
  assert.equal(log.restore(next).steps, 128)
})

test('非法移动的草稿被忽略，浏览器禁止读写仍能完成本局', () => {
  const db = memory()
  db.values.set('user', JSON.stringify({ id: 6, moves: [2] }))
  assert.equal(createMoveLog('user', db).restore(game).steps, 0)
  const blocked = () => { throw new Error('storage disabled') }
  const log = createMoveLog('user', { getItem: blocked, setItem: blocked })
  assert.equal(log.restore(game).steps, 0)
  log.append(7, false)
  log.append(8, true)
  assert.deepEqual(log.moves, [7, 8])
})

test('连续移动在延迟后自动落盘', async () => {
  const db = memory()
  const log = createMoveLog('user', db)
  log.restore(game)
  for (let i = 0; i < 4; i++) log.append(7, false)
  await new Promise(resolve => setTimeout(resolve, 200))
  assert.deepEqual(db.writes, [1, 4])
})

test('数独跨分段恢复时仍能改填，和同编号的华容道进度互不影响', () => {
  const db = memory()
  const sudoku: Game = { ...game, size: 4, board: [0,2,3,4,3,4,1,2,2,1,4,3,4,3,2,0] }
  const puzzleLog = createMoveLog('puzzle', db)
  puzzleLog.restore(game)
  puzzleLog.append(7, false)
  const log = createMoveLog('sudoku', db, 'sudoku')
  log.restore(sudoku)
  for (let i = 0; i < 128; i++) log.append(i % 2 ? 2 : 3, false)
  log.append(1, false)
  log.append(151, true)
  const resumed = createMoveLog('sudoku', db, 'sudoku')
  const restored = resumed.restore(sudoku)
  assert.equal(restored.steps, 130)
  assert.deepEqual(restored.board, [1,2,3,4,3,4,1,2,2,1,4,3,4,3,2,1])
  assert.deepEqual(resumed.moves, log.moves)
  assert.equal(puzzleLog.restore(game).steps, 1)
  assert.deepEqual(resumed.restore({ ...sudoku, id: 7 }).board, sudoku.board)
  assert.deepEqual(resumed.restore({ ...sudoku, status: 'won' }).board, restored.board)
})
