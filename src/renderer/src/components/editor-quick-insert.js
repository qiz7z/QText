import { createTable } from '@milkdown/kit/preset/gfm'
import { closeHistory } from '@milkdown/prose/history'
import { TextSelection } from '@milkdown/prose/state'

function newBlock(ctx, nodes, type) {
  switch (type) {
    case 'table': return createTable(ctx, 3, 3)
    case 'divider': return nodes.hr.create()
    case 'code': return nodes.code_block.create()
    case 'math': return nodes.code_block.create({ language: 'LaTeX' })
    case 'mermaid': return nodes.code_block.create({ language: 'mermaid' })
    case 'bullet':
    case 'ordered':
    case 'task': {
      const list = type === 'ordered' ? nodes.ordered_list : nodes.bullet_list
      const item = nodes.list_item.create(type === 'task' ? { checked: false } : null, nodes.paragraph.create())
      return list.create(null, item)
    }
    default: return null
  }
}

// Unlike the slash menu, there is no query to clear. Never replace selected
// text, or split a table cell, list, code block or other structured block.
export function quickInsertTransaction(ctx, state, type) {
  const { schema: { nodes }, selection: { empty, $to } } = state
  const block = newBlock(ctx, nodes, type)
  if (!block) return null
  const tr = closeHistory(state.tr)
  let pos = $to.depth ? $to.after(1) : $to.pos
  let end = pos
  if (empty && $to.depth === 1 && [nodes.paragraph, nodes.heading].includes($to.parent.type)) {
    if (!$to.parentOffset) {
      pos = $to.before(1)
      // Reuse an empty line, otherwise keep the entire original paragraph.
      if ($to.parent.content.size) end = pos
    } else if ($to.parentOffset < $to.parent.content.size) {
      tr.split($to.pos, 1, [{ type: nodes.paragraph }])
      pos = end = $to.pos + 1
    }
  }
  tr.replaceWith(pos, end, block)
  // A divider is a leaf. Leave a writable line below it, not a node selection.
  let caret = pos + 1
  if (type === 'divider') {
    if (tr.doc.nodeAt(caret)?.type !== nodes.paragraph) tr.insert(caret, nodes.paragraph.create())
    caret++
  }
  return tr.setSelection(TextSelection.near(tr.doc.resolve(caret))).scrollIntoView()
}
