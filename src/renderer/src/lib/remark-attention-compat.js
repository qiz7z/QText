// mdast-util-to-markdown's current phrasing writer no longer consumes the
// surrounding-encoding requests used by mdast-util-to-markdown-cjk-friendly.
// Keep the CJK handler's flanking decisions (and authored markers), but consume
// those requests while joining its siblings. Non-attention containers keep the
// upstream implementation, including its native attention algorithm.
import { defaultHandlers } from 'mdast-util-to-markdown'
import { htmlBlockNames, htmlRawNames } from 'micromark-util-html-tag-name'

const encode = (character) => `&#x${character.codePointAt(0).toString(16).toUpperCase()};`
const first = (value) => [...value][0] || ''
const last = (value) => [...value].at(-1) || ''
const interruptsParagraph = (value) => {
  if (/^[ \t]*<(?:!|\?)/.test(value)) return true
  const tag = /^[ \t]*<(\/?)([a-z][a-z0-9-]*)(?=[\s/>]|$)/i.exec(value)
  return Boolean(tag && (htmlBlockNames.includes(tag[2].toLowerCase()) ||
    (!tag[1] && htmlRawNames.includes(tag[2].toLowerCase()))))
}

function joinAttention(parent, state, info) {
  const children = parent.children || []
  const results = []
  let before = info.before
  let tracker = state.createTracker(info)
  let encodeAfter = false
  const surrounding = state.attentionEncodeSurroundingInfo
  state.indexStack.push(-1)
  try {
    for (let index = 0; index < children.length; index += 1) {
      state.indexStack[state.indexStack.length - 1] = index
      const child = children[index]
      const next = children[index + 1]
      let after = info.after
      // Peeking must not consume an earlier handler's supplementary-character
      // request: only the actual text serialization owns that request.
      if (next) {
        const handle = state.handle.handlers[next.type]
        const pending = state.cjkFriendlyEncodeAfterSupplementaryText
        const request = state.attentionEncodeSurroundingInfo
        try {
          after = handle ? first((handle.peek || handle)(next, parent, state, {
            before: '', after: '', ...tracker.current()
          })) : ''
        } finally {
          state.cjkFriendlyEncodeAfterSupplementaryText = pending
          state.attentionEncodeSurroundingInfo = request
        }
      }
      if (/[\r\n]$/.test(before || '') && child.type === 'html' && interruptsParagraph(child.value)) {
        results[results.length - 1] = results.at(-1).replace(/(\r?\n|\r)$/, ' ')
        before = ' '
        tracker = state.createTracker(info)
        tracker.move(results.join(''))
      }
      state.attentionEncodeSurroundingInfo = null
      let value = state.handle(child, parent, state, { ...tracker.current(), before, after })
      const request = state.attentionEncodeSurroundingInfo
      if (!value) continue
      if (encodeAfter) {
        const character = first(value)
        value = encode(character) + value.slice(character.length)
      }
      if (request?.before && results.length) {
        const previous = results.at(-1)
        const character = last(previous)
        results[results.length - 1] = previous.slice(0, -character.length) + encode(character)
        tracker = state.createTracker(info)
        tracker.move(results.join(''))
      }
      encodeAfter = request?.after === true
      results.push(value)
      tracker.move(value)
      before = last(value)
    }
    return results.join('')
  } finally {
    state.indexStack.pop()
    state.attentionEncodeSurroundingInfo = surrounding
  }
}

export function attentionCompatibleRootHandler(node, parent, state, info) {
  const original = state.containerPhrasing
  state.containerPhrasing = (container, context) => (
    container.children?.some((child) => state.handle.handlers[child.type]?.qtextCjkAttention)
      ? joinAttention(container, state, context)
      : original.call(state, container, context)
  )
  try {
    return defaultHandlers.root(node, parent, state, info)
  } finally {
    state.containerPhrasing = original
  }
}
