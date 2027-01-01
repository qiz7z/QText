import assert from 'node:assert/strict'
import { outlineVisibility } from '../src/renderer/src/components/outline-model.js'

// Preserve the original backwards-walk definition as a differential oracle.
const reference = (headings, collapsed) => {
  const visible = []
  const displayIndices = []
  for (let i = 0; i < headings.length; i++) {
    let level = headings[i].level
    let hiddenBy = -1
    for (let j = i - 1; j >= 0; j--) {
      if (headings[j].level < level) {
        if (collapsed.has(j)) hiddenBy = j
        level = headings[j].level
      }
    }
    visible[i] = hiddenBy < 0
    displayIndices[i] = hiddenBy < 0 ? i : hiddenBy
  }
  return { visible, displayIndices }
}
for (const levels of [[], [1], [2, 2, 2], [1, 2, 3, 4, 2, 3], [2, 4, 6, 3, 5, 1, 6], [6, 6, 6, 1, 2]]) {
  const headings = levels.map(level => ({ level }))
  for (const collapsed of [new Set(), new Set([0]), new Set([1, 2]), new Set(levels.map((_, i) => i))]) {
    assert.deepEqual(outlineVisibility(headings, collapsed), reference(headings, collapsed))
  }
}
let seed = 51388
const random = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n }
for (let run = 0; run < 500; run++) {
  const headings = Array.from({ length: random(180) }, () => ({ level: random(6) + 1 }))
  const collapsed = new Set(headings.map((_, i) => i).filter(() => random(3) === 0))
  assert.deepEqual(outlineVisibility(headings, collapsed), reference(headings, collapsed), 'random hierarchy ' + run)
}
let reads = 0
const large = Array.from({ length: 20000 }, () => ({ get level() { reads++; return 2 } }))
const start = performance.now()
const flat = outlineVisibility(large, new Set())
assert.equal(flat.visible.every(Boolean), true)
assert.equal(flat.displayIndices.at(-1), 19999)
assert.ok(reads <= large.length * 2, 'visibility must not repeatedly scan preceding headings')
console.log(`PASS outline visibility: 500 differential cases, outermost folded ancestor, skipped levels; 20,000 headings in ${(performance.now()-start).toFixed(1)}ms, ${reads} level reads`)
