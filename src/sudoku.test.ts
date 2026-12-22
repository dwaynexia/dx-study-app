import assert from 'node:assert/strict'
import test from 'node:test'
import { conflicts, related, replaySudoku, sudokuHint, sudokuMove, sudokuPreview, sudokuSolution, sudokuSolved, undoSteps } from './sudoku.ts'

const clues = [0, 2, 3, 4, 3, 4, 0, 2, 2, 1, 4, 3, 4, 3, 2, 0]
const solution = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1]

test('行、列和宫的冲突会同时标出两格，6 阶按 2 × 3 分宫', () => {
  for (const [size, inBox, outside] of [[4, 5, 6], [6, 8, 9], [9, 20, 21]]) {
    assert.equal(related(0, inBox, size), true)
    assert.equal(related(0, outside, size), false)
    const board = Array(size * size).fill(0)
    board[0] = board[size - 1] = board[inBox] = board[size * (size - 1)] = 2
    assert.deepEqual(conflicts(board, size), new Set([0, size - 1, inBox, size * (size - 1)]))
    const preview = sudokuPreview(size)
    assert.equal(conflicts(preview, size).size, 0)
    assert.equal(sudokuSolved(sudokuSolution(preview, size), size), true)
  }
})

test('解题、提示与通关校验覆盖三种棋盘，提示优先选中格且不写入答案', () => {
  for (const [size, answer] of [
    [4, solution],
    [6, '123456456123234561561234345612612345'.split('').map(Number)],
    [9, '534678912672195348198342567859761423426853791713924856961537284287419635345286179'.split('').map(Number)],
  ] as const) {
    const puzzle = answer.map((n, i) => i % (size + 1) === 0 ? 0 : n)
    assert.deepEqual(sudokuSolution(puzzle, size), answer)
    assert.equal(sudokuHint(puzzle, puzzle, size, size + 1)?.cell, size + 1)
    assert.equal(puzzle[size + 1], 0)
    assert.equal(sudokuSolved(puzzle, size), false)
    assert.equal(sudokuSolved(answer, size), true)
    assert.equal(sudokuSolved(answer.map((n, i) => i ? n : answer[1]), size), false)
  }
  const wrong = sudokuMove(clues, clues, 4, 62)!
  assert.equal(sudokuHint(clues, wrong, 4, 0)?.cell, 6)
  assert.deepEqual(sudokuSolution(clues, 4), solution)
})

test('可改填和擦除，不能改题目、越界、重复操作或在通关后追加步骤', () => {
  assert.deepEqual(replaySudoku(clues, clues, 4, [3, 0, 1, 62, 61, 151]), solution)
  assert.equal(clues[0], 0)
  for (const moves of [[-1], [1.2], [5], [10], [11], [160], [0], [1, 1], [1, 61, 151, 0]]) {
    assert.equal(replaySudoku(clues, clues, 4, moves), null)
  }
})

test('恢复后的撤销可以逐步还原填数、改填及擦除', () => {
  const steps = [3, 62, 1, 60]
  const undo = undoSteps(steps)
  assert.deepEqual(undo, [0, 60, 3, 62])
  assert.deepEqual(replaySudoku(clues, clues, 4, [...steps, ...undo.reverse()]), clues)
})
