const normalizeTextareaNewlines = (value) =>
  String(value || '').replace(/\r\n?/g, '\n')

const commonChange = (previous, next) => {
  let start = 0
  const minimum = Math.min(previous.length, next.length)
  while (start < minimum && previous[start] === next[start]) start += 1

  let previousEnd = previous.length
  let nextEnd = next.length
  while (
    previousEnd > start &&
    nextEnd > start &&
    previous[previousEnd - 1] === next[nextEnd - 1]
  ) {
    previousEnd -= 1
    nextEnd -= 1
  }
  return { start, previousEnd, nextEnd }
}

const lineEndingNear = (source, offset) => {
  const next = source.indexOf('\n', Math.max(0, offset))
  if (next >= 0) return source[next - 1] === '\r' ? '\r\n' : '\n'
  const previous = source.lastIndexOf('\n', Math.max(0, offset - 1))
  if (previous >= 0) return source[previous - 1] === '\r' ? '\r\n' : '\n'
  return source.includes('\r\n') ? '\r\n' : '\n'
}

// Only CRLF contracts in a textarea. A lone CR changes character, not
// length. At a caret between CR and LF the CR already counts as one.
export const sourceOffsetFromTextareaOffset = (source, textareaOffset) => {
  let raw = Math.max(0, Math.round(textareaOffset || 0))
  for (let cr = source.indexOf('\r\n'); cr >= 0 && cr < raw; cr = source.indexOf('\r\n', cr + 2)) raw++
  return Math.min(source.length, raw)
}

// A scroll map can contain thousands of offsets. Walk CRLF pairs once for
// successive positions, resetting on a backwards jump. No per-document index.
export const createTextareaOffsetMapper = (source) => {
  let cr = source.indexOf('\r\n')
  let skipped = 0
  let last = 0
  return (sourceOffset) => {
    const target = Math.max(0, Math.min(Math.round(sourceOffset || 0), source.length))
    if (target < last && skipped) {
      cr = source.indexOf('\r\n')
      skipped = 0
    }
    while (cr >= 0 && cr + 1 < target) {
      skipped++
      cr = source.indexOf('\r\n', cr + 2)
    }
    last = target
    return target - skipped
  }
}

export const textareaOffsetFromSourceOffset = (source, sourceOffset) =>
  createTextareaOffsetMapper(source)(sourceOffset)

// Browsers normalize every textarea newline to LF. Patch only the user's
// normalized edit back into the raw source snapshot so CRLF, mixed line
// endings, BOM, and every untouched byte survive source-mode editing.
export const preserveTextareaSourceEdit = (previousSource, nextTextareaValue) => {
  const source = String(previousSource || '')
  const next = normalizeTextareaNewlines(nextTextareaValue)
  // With LF-only source there are no raw line endings to reconstruct.
  if (!source.includes('\r')) return next
  const previous = normalizeTextareaNewlines(source)
  if (previous === next) return source

  const { start, previousEnd, nextEnd } = commonChange(previous, next)
  const rawStart = sourceOffsetFromTextareaOffset(source, start)
  const rawEnd = sourceOffsetFromTextareaOffset(source, previousEnd)
  const eol = lineEndingNear(source, rawStart)
  const replacement = next.slice(start, nextEnd).replace(/\n/g, eol)
  return source.slice(0, rawStart) + replacement + source.slice(rawEnd)
}

export const getTextareaSourceValue = (textarea) =>
  textarea?.__qtextSourceRawValue ?? textarea?.value ?? ''

export const updateTextareaSourceFromDom = (textarea) => {
  if (!textarea) return ''
  const next = preserveTextareaSourceEdit(getTextareaSourceValue(textarea), textarea.value || '')
  textarea.__qtextSourceRawValue = next
  return next
}

export const applyTextareaSourceEdit = (textarea, nextTextareaValue) => {
  if (!textarea) return ''
  const next = preserveTextareaSourceEdit(
    getTextareaSourceValue(textarea),
    nextTextareaValue
  )
  textarea.value = nextTextareaValue
  textarea.__qtextSourceRawValue = next
  return next
}

export const setTextareaSourceValue = (textarea, source) => {
  if (!textarea) return ''
  const next = String(source || '')
  textarea.value = next
  textarea.__qtextSourceRawValue = next
  return next
}

export const sourceOffsetForTextarea = (textarea, textareaOffset) =>
  sourceOffsetFromTextareaOffset(getTextareaSourceValue(textarea), textareaOffset)

export const textareaOffsetForSource = (textarea, sourceOffset) =>
  textareaOffsetFromSourceOffset(getTextareaSourceValue(textarea), sourceOffset)
