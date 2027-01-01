import assert from 'node:assert/strict'
import { tableMutationsNeedColumnSync } from '../src/renderer/src/components/editor-table-layout-mutations.js'

// Minimal DOM tree: track descendant queries separately from cheap ancestor
// checks, so the regression is deterministic instead of relying on timing.
let queries = 0
const element = (parent = null, isTable = false) => ({
  nodeType: 1,
  parentElement: parent,
  children: [],
  classList: { contains: name => name === 'milkdown-table-block' && isTable },
  closest(selector) {
    assert.equal(selector, '.milkdown-table-block')
    return isTable ? this : this.parentElement?.closest(selector)
  },
  querySelector(selector) {
    queries++
    for (const child of this.children) {
      if (child.classList.contains('milkdown-table-block')) return child
      const found = child.querySelector(selector)
      if (found) return found
    }
    return null
  }
})
const root = element()
const paragraph = element(root)
const table = element(root, true)
const cell = element(table)
root.children.push(paragraph, table)
table.children.push(cell)
const children = (target, addedNodes = [], removedNodes = []) => ({ type: 'childList', target, addedNodes, removedNodes })
const attr = (target, attributeName) => ({ type: 'attributes', target, attributeName })
const needsSync = (...mutations) => tableMutationsNeedColumnSync(mutations)

assert.equal(needsSync(), false)
assert.equal(needsSync(children(root, [paragraph])), false, 'unrelated paragraph inserted alongside a table')
assert.equal(needsSync(children(root, [], [paragraph])), false, 'unrelated paragraph removed alongside a table')
assert.equal(needsSync(children(paragraph, [{ nodeType: 3, parentElement: paragraph }])), false)
assert.equal(needsSync(children(table, [cell])), true)
assert.equal(needsSync(children(cell, [{ nodeType: 3, parentElement: cell }])), true)
assert.equal(needsSync(children({ nodeType: 3, parentElement: cell })), true)
assert.equal(needsSync(children(root, [table])), true, 'direct table insertion')
assert.equal(needsSync(children(root, [], [table])), true, 'direct table removal')
const detachedWrapper = element()
detachedWrapper.children.push(element(detachedWrapper, true))
assert.equal(needsSync(children(root, [detachedWrapper])), true, 'inserted subtree contains a table')
assert.equal(needsSync(children(root, [], [detachedWrapper])), true, 'removed subtree contains a table')
assert.equal(needsSync(attr(cell, 'data-colwidth')), true)
assert.equal(needsSync(attr(cell, 'colspan')), true)
assert.equal(needsSync(attr(table, 'data-show')), false, 'control visibility does not change columns')
assert.equal(needsSync(attr(paragraph, 'colspan')), false)
assert.equal(needsSync(children(root, [paragraph]), attr(cell, 'data-colwidth')), true, 'mixed batch retains table changes')

// Root mutations with text nodes never scan the unchanged, potentially huge
// document. The previous target.querySelector() visited its existing tables.
queries = 0
for (let i = 0; i < 20000; i++) {
  assert.equal(needsSync(children(root, [{ nodeType: 3, parentElement: root }])), false)
}
assert.equal(queries, 0, 'no descendant query against the unchanged document')
console.log('table mutation column sync: PASS (20,000 unrelated root mutations, zero document queries)')
