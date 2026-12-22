import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Eraser, Lightbulb, Undo2 } from 'lucide-react'
import { boxSize, conflicts, related, sudokuHint, undoSteps } from './sudoku'

interface Props {
  size: number
  clues: number[]
  board: number[]
  playing: boolean
  disabled: boolean
  move: (step: number) => void
  moves: number[]
}

export function SudokuBoard({ size, clues, board, playing, disabled, move, moves }: Props) {
  const panel = useRef<HTMLDivElement>(null)
  const currentCell = useRef<HTMLButtonElement>(null)
  const [selected, setSelected] = useState(() => Math.max(0, board.indexOf(0)))
  const [hint, setHint] = useState('')
  const [undo, setUndo] = useState(() => undoSteps(moves))
  const { rows, cols } = boxSize(size)
  const duplicates = conflicts(board, size)
  const fixed = !!clues[selected]
  const editable = playing && !disabled

  useEffect(() => {
    if (playing && panel.current && panel.current.getBoundingClientRect().top < 0) {
      panel.current.scrollIntoView({ block: 'start' })
    }
  }, [playing])

  useEffect(() => {
    currentCell.current?.focus({ preventScroll: true })
  }, [selected, playing])

  function select(cell: number) {
    setSelected(cell)
    setHint('')
  }

  function fill(digit: number) {
    if (!editable || fixed || digit === board[selected]) return
    setUndo([...undo, selected * 10 + board[selected]])
    setHint('')
    move(selected * 10 + digit)
  }

  function undoLast() {
    const step = undo.at(-1)
    if (!editable || step === undefined) return
    setUndo(undo.slice(0, -1))
    select(Math.floor(step / 10))
    move(step)
  }

  function showHint() {
    const next = sudokuHint(clues, board, size, selected)
    if (!next) return
    select(next.cell)
    setHint(next.text)
  }

  function keyboard(event: KeyboardEvent) {
    if (!editable || event.altKey) return
    const key = event.key
    if (event.ctrlKey || event.metaKey) {
      if (key.toLowerCase() !== 'z') return
      undoLast()
    } else if (/^[1-9]$/.test(key) && Number(key) <= size) fill(Number(key))
    else if (['Backspace', 'Delete', '0'].includes(key)) fill(0)
    else if (key === 'ArrowUp') select(selected >= size ? selected - size : selected)
    else if (key === 'ArrowDown') select(selected + size < board.length ? selected + size : selected)
    else if (key === 'ArrowLeft') select(selected % size ? selected - 1 : selected)
    else if (key === 'ArrowRight') select(selected % size < size - 1 ? selected + 1 : selected)
    else return
    event.preventDefault()
  }

  const help = hint || (duplicates.size ? '红色数字重复了，请检查行、列和宫。'
    : fixed ? '题目数字不能修改，请选择空格。' : '选中格子，点击下方数字或用键盘填写。')

  return <div className="sudoku" ref={panel} onKeyDown={keyboard}>
    <div className="sudoku-grid" role="group" aria-label={`${size} 阶数独，方向键选格，数字键填写，退格键擦除`}
      style={{ gridTemplateColumns: `repeat(${size}, 1fr)`, fontSize: `clamp(17px, ${50 / size}cqw, 48px)` }}>
      {board.map((n, i) => {
        const row = Math.floor(i / size), col = i % size
        const chosen = playing && i === selected
        const line = (col && col % cols === 0 ? ' box-left' : '') + (row && row % rows === 0 ? ' box-top' : '')
        const highlight = !playing ? '' : chosen ? ' chosen' : n && n === board[selected] ? ' same'
          : related(i, selected, size) ? ' related' : ''
        const label = `第 ${row + 1} 行第 ${col + 1} 列，${clues[i] ? '题目数字' : ''}${n || '空格'}${duplicates.has(i) ? '，重复' : ''}`
        return <div className={'sudoku-cell' + line} key={i}>
          <button ref={chosen ? currentCell : null} className={(clues[i] ? 'given' : 'entry') + highlight + (duplicates.has(i) ? ' conflict' : '')}
            aria-label={label} aria-pressed={chosen} disabled={!editable} tabIndex={chosen ? 0 : -1}
            onClick={() => select(i)}>{n || ''}</button>
        </div>
      })}
    </div>
    {playing && <>
      <p role="status" className={'sudoku-help' + (hint ? ' hint' : duplicates.size ? ' warning' : '')}>{help}</p>
      <div className="digit-pad" aria-label="填入数字" role="group">
        {Array.from({ length: size }, (_, i) => i + 1).map(n =>
          <button key={n} disabled={disabled || fixed} onClick={() => fill(n)} aria-label={`填入 ${n}`}>{n}</button>)}
      </div>
      <div className="sudoku-tools">
        <button disabled={disabled || !undo.length} onClick={undoLast}><Undo2 />撤销</button>
        <button disabled={disabled || fixed || !board[selected]} onClick={() => fill(0)}><Eraser />擦除</button>
        <button disabled={disabled} onClick={showHint}><Lightbulb />提示</button>
      </div>
    </>}
  </div>
}
