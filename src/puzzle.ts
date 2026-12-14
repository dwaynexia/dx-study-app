export function slide(board: number[], size: number, tile: number): number[] | null {
  const blank = board.indexOf(0)
  const pos = board.indexOf(tile)
  if (tile <= 0 || blank < 0 || pos < 0) return null
  const distance = Math.abs(Math.floor(blank / size) - Math.floor(pos / size)) + Math.abs(blank % size - pos % size)
  if (distance !== 1) return null
  const next = board.slice()
  next[blank] = tile
  next[pos] = 0
  return next
}

export function ordered(size: number) {
  return Array.from({ length: size * size }, (_, i) => (i + 1) % (size * size))
}

export function isSolved(board: number[]) {
  return board.every((tile, i) => tile === (i + 1) % board.length)
}

export function replay(initial: number[], size: number, moves: number[]) {
  let board = initial
  for (const tile of moves) {
    const next = slide(board, size, tile)
    if (!next || isSolved(board)) return null
    board = next
  }
  return board
}

export function clock(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

export function winRate(won: number, started: number) {
  return started > 0 ? `${Number((100 * won / started).toFixed(1))}%` : '—'
}

export function placedCount(board: number[]) {
  return board.reduce((total, tile, index) => total + Number(tile === index + 1), 0)
}
