// A mutation target may be the whole ProseMirror root. Searching its descendants
// would treat every inserted paragraph / CodeMirror redraw as a table change.
// Only ancestors of the target and the actual added/removed subtrees matter.
const tableSelector = '.milkdown-table-block'
const insideTable = (node) => {
  const element = node?.nodeType === 1 ? node : node?.parentElement
  return Boolean(element?.closest?.(tableSelector))
}
const containsTable = (node) => node?.nodeType === 1 && Boolean(
  node.classList?.contains('milkdown-table-block') || node.querySelector?.(tableSelector)
)

export const tableMutationsNeedColumnSync = (mutations) => mutations.some((mutation) => {
  if (mutation.type === 'attributes') {
    return (mutation.attributeName === 'data-colwidth' || mutation.attributeName === 'colspan') &&
      insideTable(mutation.target)
  }
  return mutation.type === 'childList' && (
    insideTable(mutation.target) ||
    [...mutation.addedNodes, ...mutation.removedNodes].some(containsTable)
  )
})
