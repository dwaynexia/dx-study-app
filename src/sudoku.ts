export function boxSize(size: number) {
  return { rows: size === 9 ? 3 : 2, cols: size === 4 ? 2 : 3 }
}

export function related(a: number, b: number, size: number) {
  const { rows, cols } = boxSize(size)
  return Math.floor(a / size) === Math.floor(b / size) || a % size === b % size ||
    (Math.floor(a / (size * rows)) === Math.floor(b / (size * rows)) &&
     Math.floor(a % size / cols) === Math.floor(b % size / cols))
}

export function conflicts(board: number[], size: number) {
  const duplicates = new Set<number>()
  board.forEach((digit, i) => {
    if (!digit) return
    for (let j = 0; j < i; j++) {
      if (digit === board[j] && related(i, j, size)) {
        duplicates.add(i)
        duplicates.add(j)
      }
    }
  })
  return duplicates
}

export function sudokuSolved(board: number[], size: number) {
  return board.length === size * size && board.every(n => Number.isInteger(n) && n > 0 && n <= size)
    && conflicts(board, size).size === 0
}

// 与后台共用整数步骤。个位为填入的数字（0 表示擦除），其余位为格子下标。
export function sudokuMove(clues: number[], board: number[], size: number, move: number) {
  const cell = Math.floor(move / 10)
  const digit = move % 10
  if (!Number.isInteger(move) || move < 0 || clues[cell] !== 0 || digit > size || board[cell] === digit) return null
  const next = board.slice()
  next[cell] = digit
  return next
}

// 从已验证的存档中恢复每次填写前的数字。撤销也会作为一次改填提交给后台。
export function undoSteps(moves: number[]) {
  const previous: number[] = []
  return moves.map(move => {
    const cell = Math.floor(move / 10)
    const reverse = cell * 10 + (previous[cell] ?? 0)
    previous[cell] = move % 10
    return reverse
  })
}

export function replaySudoku(clues: number[], board: number[], size: number, moves: number[]) {
  for (const move of moves) {
    if (sudokuSolved(board, size)) return null
    const next = sudokuMove(clues, board, size, move)
    if (!next) return null
    board = next
  }
  return board
}

function onlyChoice(board: number[], size: number, cell: number) {
  const used = new Set(board.filter((_, i) => related(cell, i, size)))
  let choice = 0
  for (let digit = 1; digit <= size; digit++) {
    if (used.has(digit)) continue
    if (choice) return 0
    choice = digit
  }
  return choice
}

// 出题时已确保每一步都能找到只有一个候选数的格子。
export function sudokuSolution(clues: number[], size: number) {
  const result = clues.slice()
  let changed
  do {
    changed = false
    result.forEach((value, i) => {
      if (value) return
      result[i] = onlyChoice(result, size, i)
      if (result[i]) changed = true
    })
  } while (changed)
  return result
}

export function sudokuHint(clues: number[], board: number[], size: number, selected: number) {
  const solution = sudokuSolution(clues, size)
  const wrong = board.findIndex((digit, i) => digit && digit !== solution[i])
  if (wrong !== -1) return { cell: wrong, text: '这格填错了，试着擦掉重填。' }
  const single = (i: number) => !board[i] && onlyChoice(board, size, i)
  const cell = single(selected) ? selected : board.findIndex((_, i) => single(i))
  if (cell === -1) return null
  return { cell, text: `排除行、列、宫里已有的数，只剩 ${solution[cell]}。` }
}

// 开局前展示固定样题，正式对局由后台出题。
const examples: Record<number, string> = {
  4: '0020324001340300',
  6: '400002000103310406204031102000600005',
  9: '006700215000006370300020046002510000059040780000072100630080004094300000821004600',
}

export function sudokuPreview(size: number) {
  return Array.from(examples[size], Number)
}
