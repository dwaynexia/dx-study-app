import assert from 'node:assert/strict'
import test from 'node:test'
import { clock, isSolved, ordered, replay, slide, winRate } from './puzzle.ts'

for (const size of [3,4,5]) {
  test(`${size} 阶棋盘可以合法移动并恢复`, () => {
    const goal = ordered(size)
    const tile = size * size - 1
    const away = slide(goal,size,tile)!
    assert.ok(away)
    assert.deepEqual(replay(away,size,[tile]),goal)
    assert.ok(isSolved(goal))
    assert.equal(isSolved(away),false)
    assert.equal(slide(goal,size,1),null)
    assert.equal(slide(goal,size,0),null)
    assert.equal(replay(away,size,[tile,tile]),null)
  })
}
test('行尾和下一行的行首不相邻', () => {
  assert.equal(slide([1,2,0,3,4,5,6,7,8],3,3),null)
})
test('通关率包含未完成局，耗时可跨小时', () => {
  assert.equal(winRate(0,0),'—')
  assert.equal(winRate(0,2),'0%')
  assert.equal(winRate(2,3),'66.7%')
  assert.equal(clock(3601000),'60:01')
})
