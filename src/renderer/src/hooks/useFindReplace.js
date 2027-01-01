// In-document find & replace (issue #19). Extracted verbatim in behavior from
// App.jsx (phase-2 refactor, US-2).
//
// Two backends, selected by what's mounted for the active tab:
//   - source <textarea> (plain-text / heavy-as-source / global source mode):
//     matches are character offsets into el.value; replace rewrites the string
//     bottom-up and writes it back through the uncontrolled-textarea contract
//     (el.value + liveContentRef + commitLive — see applyReplace).
//   - rich Crepe editor: matches are DOM Ranges painted via the CSS Custom
//     Highlight API (find.js); replace converts each Range to ProseMirror
//     positions via the view and inserts in one transaction.
//
// `replaceRef` is returned so the findbar's replace-input onChange can write it
// (applyReplace reads it); `find.replace` (state) mirrors it for the input value.
//
// Options:
//   editorHosts / sourceTextareas — per-tab surface maps for the focused pane
//   editorHostRef / sourceRef     — fallback single-pane refs (never reassigned)
//   editorApis    — ref map of tab id → rich editor API (richView uses activeId)
//   activeId      — current focused document id (richView + source-replace target)
//   commitLive    — flush one tab's pending textarea edit (uncontrolled contract)
//   liveContentRef— ref map of tab id → latest uncommitted textarea value
//   onSourceEdit  — notify the source/preview owner of a programmatic edit
import { useCallback, useEffect, useRef, useState } from 'react'
import { applyTextareaSourceEdit } from '../source-text-fidelity.js'
import {
  clearFindHighlights,
  clearSourceFindHighlight,
  findRangesInEl,
  paintFindHighlights,
  paintSourceFindHighlight,
  revealSourceFindMatch,
  scrollRangeIntoView,
  matchIndices
} from '../find.js'

export function useFindReplace({ editorHostRef, sourceRef, editorHosts, sourceTextareas, editorApis, activeId, viewModeKey, sourceFindActive = true, commitLive, liveContentRef, findSwitchOwnerRef, onSourceEdit }) {
  const [find, setFind] = useState({ open: false, query: '', matches: 0, active: 0, replace: '' })
  // Current match set: Range objects (rich editor) or character offsets (source).
  const findRangesRef = useRef([])
  const findQueryRef = useRef('')
  const replaceRef = useRef('')
  const activeIdxRef = useRef(-1)
  // A delayed source refresh must not undo newer navigation, even when the
  // query text hasn't changed (Next/Previous in the same animation frame).
  const sourceRefreshRef = useRef(null)
  const resultRefreshRef = useRef(null)
  const matchSnapshotRef = useRef(null)
  const findOpenRef = useRef(find.open)
  findOpenRef.current = find.open
  const cancelSourceRefresh = useCallback(() => {
    if (sourceRefreshRef.current !== null) cancelAnimationFrame(sourceRefreshRef.current)
    sourceRefreshRef.current = null
    if (resultRefreshRef.current !== null) cancelAnimationFrame(resultRefreshRef.current)
    resultRefreshRef.current = null
  }, [])
  useEffect(() => cancelSourceRefresh, [cancelSourceRefresh])
  // performance.now() of the last find navigation (query typed, next/prev,
  // replace). A rich/source switch keeps the find result only when this is
  // newer than the user's last click/keystroke in the document.
  const findNavAtRef = useRef(0)
  const findInputRef = useRef(null)
  const replaceInputRef = useRef(null)
  const sourceFindTextareaRef = useRef(null)
  const findContextRef = useRef({ activeId, viewModeKey })
  // Search callbacks stay stable; resolve their target from the latest render,
  // not the tab captured when the hook was first mounted.
  const targetIdRef = useRef(activeId)
  targetIdRef.current = activeId
  const viewModeKeyRef = useRef(viewModeKey)
  viewModeKeyRef.current = viewModeKey
  // A source + rich split has two visible surfaces. The most recently focused
  // one is the find target; ordinary source/plain-text views keep this true.
  const sourceFindActiveRef = useRef(sourceFindActive)
  sourceFindActiveRef.current = sourceFindActive

  // Discriminate the active view: the source <textarea> sets sourceRef only when
  // it's mounted (source mode or a .txt doc); otherwise we're in the rich editor.
  const richRoot = () => (editorHosts ? editorHosts.current[targetIdRef.current] : editorHostRef.current)?.querySelector('.ProseMirror') || null
  const activeSourceTextarea = () => {
    if (!sourceFindActiveRef.current) return null
    const isVisibleSource = (el) => {
      if (!el?.isConnected) return false
      const rect = el.getBoundingClientRect()
      const style = el.ownerDocument.defaultView.getComputedStyle(el)
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0
    }
    // Never pick the first visible textarea: two document panes may both
    // expose one. Do not overwrite sourceRef (owned by the mode switcher).
    const current = sourceTextareas ? sourceTextareas.current[targetIdRef.current] : sourceRef.current
    if (isVisibleSource(current)) return current
    return null
  }
  // The active rich editor's ProseMirror view (null in source/plain-text mode).
  // Used to turn a find DOM Range into document positions for replacement.
  const richView = () => editorApis.current[targetIdRef.current]?.getView?.() || null
  const runSourceFind = (el, q, preferActive = 0, reveal = true, followCaret = !reveal) => {
    const hits = matchIndices(el.value, q)
    findRangesRef.current = hits
    let i = hits.length ? Math.min(preferActive, hits.length - 1) : -1
    matchSnapshotRef.current = { id: targetIdRef.current, surface: el, content: el.value }
    if (followCaret && hits.length) {
      // The caret owns the view: make the match at/after it current, and only
      // paint it — never move the caret or scroll.
      const after = hits.findIndex((hit) => hit >= el.selectionStart)
      i = after >= 0 ? after : hits.length - 1
    }
    activeIdxRef.current = i
    if (i >= 0 && q) {
      if (reveal) revealSourceFindMatch(el, hits[i], hits[i] + q.length)
      else paintSourceFindHighlight(el, hits[i], hits[i] + q.length)
      sourceFindTextareaRef.current = el
    }
    setFind((f) => ({ ...f, matches: hits.length, active: i + 1 }))
  }

  // Run a fresh search for `query`, scoped to the editor content. `preferActive`
  // is the 0-based match index to land on (clamped) — used after a replace to
  // stay on the next match instead of jumping back to the first.
  // `reveal: false` (a mode switch the caret owns) counts and paints the
  // matches without moving the selection or the scroll position.
  const runFind = useCallback((query, preferActive = 0, { reveal = true, navigate = true, followCaret = !reveal } = {}) => {
    const q = query ?? ''
    if (navigate) findNavAtRef.current = performance.now()
    findQueryRef.current = q
    clearFindHighlights()
    const sourceEl = activeSourceTextarea()
    clearSourceFindHighlight(sourceFindTextareaRef.current || sourceEl)
    sourceFindTextareaRef.current = null
    findRangesRef.current = []
    cancelSourceRefresh()
    const targetId = targetIdRef.current
    const modeKey = viewModeKeyRef.current
    sourceRefreshRef.current = requestAnimationFrame(() => {
      sourceRefreshRef.current = null
      const latest = activeSourceTextarea()
      if (latest && findQueryRef.current === q && targetIdRef.current === targetId && viewModeKeyRef.current === modeKey) runSourceFind(latest, q, preferActive, reveal, followCaret)
    })
    if (sourceEl) {
      runSourceFind(sourceEl, q, preferActive, reveal, followCaret)
      return
    }
    const root = richRoot()
    const ranges = q ? findRangesInEl(root, q) : []
    matchSnapshotRef.current = { id: targetIdRef.current, surface: root, content: richView()?.state.doc }
    findRangesRef.current = ranges
    let i = ranges.length ? Math.min(preferActive, ranges.length - 1) : -1
    if (followCaret && ranges.length) {
      const after = rangeIndexAtCaret(ranges, richView())
      if (after >= 0) i = after
    }
    activeIdxRef.current = i
    if (ranges.length) {
      paintFindHighlights(ranges, i)
      if (reveal) scrollRangeIntoView(ranges[i], root.closest('.editor-scroll'))
    }
    setFind((f) => ({ ...f, matches: ranges.length, active: i + 1 }))
  }, [cancelSourceRefresh])

  // DOM Ranges move as text nodes change, while source offsets do not. Neither
  // is safe to reuse across edits. Commands validate the current document even
  // if the input/MutationObserver refresh has not reached its next frame yet.
  const refreshIfChanged = () => {
    const source = activeSourceTextarea()
    const surface = source || richRoot()
    const content = source ? source.value : richView()?.state.doc
    const old = matchSnapshotRef.current
    if (!old || old.id !== targetIdRef.current || old.surface !== surface || old.content !== content) {
      runFind(findQueryRef.current, Math.max(0, activeIdxRef.current), { reveal: false, navigate: false, followCaret: false })
    }
  }

  const scheduleResultRefresh = useCallback((preferActive, reveal = false) => {
    cancelSourceRefresh()
    const id = targetIdRef.current
    const mode = viewModeKeyRef.current
    const query = findQueryRef.current
    resultRefreshRef.current = requestAnimationFrame(() => {
      resultRefreshRef.current = null
      if (!findOpenRef.current || targetIdRef.current !== id || viewModeKeyRef.current !== mode || findQueryRef.current !== query) return
      runFind(query, preferActive ?? Math.max(0, activeIdxRef.current), { reveal, navigate: false })
    })
  }, [cancelSourceRefresh, runFind])

  // Observe only the searched surface while the bar is open; do not add a
  // document-wide listener or scan on every App render. Coalesce mutations and
  // never steal the user's caret, focus or reading viewport during refresh.
  useEffect(() => {
    if (!find.open) return
    const source = activeSourceTextarea()
    const root = richRoot()
    const refresh = () => scheduleResultRefresh()
    const observer = !source && root ? new MutationObserver(refresh) : null
    if (source) source.addEventListener('input', refresh)
    observer?.observe(root, { childList: true, characterData: true, subtree: true })
    return () => {
      source?.removeEventListener('input', refresh)
      observer?.disconnect()
      cancelSourceRefresh()
    }
  }, [find.open, activeId, viewModeKey, scheduleResultRefresh, cancelSourceRefresh])

  // Move to the next / previous match (wrapping around).
  const stepFind = useCallback((backwards = false) => {
    refreshIfChanged()
    const items = findRangesRef.current
    if (!items.length) return
    cancelSourceRefresh()
    findNavAtRef.current = performance.now()
    let i = activeIdxRef.current + (backwards ? -1 : 1)
    if (i < 0) i = items.length - 1
    if (i >= items.length) i = 0
    activeIdxRef.current = i
    const sourceEl = activeSourceTextarea()
    if (sourceEl) {
      const el = sourceEl
      revealSourceFindMatch(el, items[i], items[i] + findQueryRef.current.length)
      sourceFindTextareaRef.current = el
    } else {
      paintFindHighlights(items, i)
      scrollRangeIntoView(items[i], richRoot()?.closest('.editor-scroll'))
    }
    setFind((f) => ({ ...f, active: i + 1 }))
  }, [cancelSourceRefresh])

  const closeFind = useCallback(() => {
    cancelSourceRefresh()
    clearFindHighlights()
    clearSourceFindHighlight(sourceFindTextareaRef.current || activeSourceTextarea())
    sourceFindTextareaRef.current = null
    findRangesRef.current = []
    activeIdxRef.current = -1
    findQueryRef.current = ''
    findOpenRef.current = false
    matchSnapshotRef.current = null
    // Keep the replace text across open/close (mirrors editors like VSCode).
    setFind((f) => ({ open: false, query: '', matches: 0, active: 0, replace: f.replace }))
  }, [cancelSourceRefresh])

  // Replace the active match (then land on the next), or every match. Works in
  // both the rich editor (DOM Range → ProseMirror positions, one transaction)
  // and the source textarea (offsets). Re-runs the search afterwards so counts
  // stay correct; for a single replace it keeps the cursor on the next match.
  const applyReplace = useCallback(
    (all = false) => {
      refreshIfChanged()
      const q = findQueryRef.current
      const repl = replaceRef.current
      if (!q) return
      const i = Math.max(0, activeIdxRef.current)

      const sourceEl = activeSourceTextarea()
      if (sourceEl) {
        const el = sourceEl
        const val = el.value
        const offsets = findRangesRef.current // number[] of match starts
        if (!offsets.length) return
        let next
        if (all) {
          // Bottom-up so earlier offsets stay valid as the string shifts.
          next = val
          for (const start of [...offsets].sort((a, b) => b - a)) {
            next = next.slice(0, start) + repl + next.slice(start + q.length)
          }
        } else {
          const start = offsets[i]
          next = val.slice(0, start) + repl + val.slice(start + q.length)
        }
        // Uncontrolled textarea: write the DOM directly + stash the value so
        // the debounced commit (and commitAllLive before save/close) persists
        // it. updateContent() alone wouldn't touch the DOM here, so the
        // replace would vanish and runFind would re-read the old value.
        const source = applyTextareaSourceEdit(el, next)
        liveContentRef.current.set(activeId, source)
        commitLive(activeId)
        // Programmatic textarea commands do not emit input/onChange. Notify
        // the existing source+preview owner without inventing keyboard events.
        onSourceEdit?.(activeId, source)
        runFind(q, all ? 0 : i)
        return
      }

      const view = richView()
      const ranges = findRangesRef.current // Range[]
      if (!view || !ranges.length) return
      const tr = view.state.tr
      if (all) {
        // Convert every range to positions, then replace bottom-up in ONE
        // transaction so earlier positions don't shift mid-loop.
        const spans = ranges
          .map((r) => [view.posAtDOM(r.startContainer, r.startOffset), view.posAtDOM(r.endContainer, r.endOffset)])
          .sort((a, b) => b[0] - a[0])
        for (const [from, to] of spans) tr.insertText(repl, from, to)
      } else {
        const r = ranges[i]
        const from = view.posAtDOM(r.startContainer, r.startOffset)
        const to = view.posAtDOM(r.endContainer, r.endOffset)
        tr.insertText(repl, from, to)
      }
      // A find-bar edit has no input event inside ProseMirror. Explicitly
      // enter the editor's user-edit path so source/dirty/close all see it.
      const editorHadFocus = view.hasFocus()
      if (!editorApis.current[activeId]?.dispatchUserTransaction?.(tr)) return
      // Preserve the find-bar input/button so repeated Enter/Space remains
      // a replace command instead of unexpectedly editing the document.
      if (editorHadFocus) view.focus()
      scheduleResultRefresh(all ? 0 : i, true)
    },
    [activeId, runFind, commitLive, scheduleResultRefresh, onSourceEdit]
  )

  // DOM Ranges (rich) and numeric offsets (source) are different backends. Any
  // tab or view-mode switch must rebuild the cache for the newly-visible view.
  // Preserve the active result while toggling rich/source in the same document;
  // a different tab starts from its first result.
  useEffect(() => {
    const previous = findContextRef.current
    findContextRef.current = { activeId, viewModeKey }
    // A rich/source toggle records whether find or the caret owns the view
    // (useSourceModeSwitch). Consume it once; other view changes keep the old
    // behavior of revealing the active result.
    const owner = findSwitchOwnerRef?.current
    if (findSwitchOwnerRef) findSwitchOwnerRef.current = null
    if (find.open) {
      const sameTab = previous.activeId === activeId
      const preferActive = sameTab ? Math.max(0, activeIdxRef.current) : 0
      const reveal = !sameTab || !owner || owner.id !== activeId || owner.findOwns
      runFind(findQueryRef.current, preferActive, { reveal, navigate: false })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, viewModeKey])

  // Open the find bar, pre-filled with the current selection (if any) — like VS
  // Code / Typora. No selection → keep the previous query.
  const openFind = useCallback((focusReplace = false) => {
    findNavAtRef.current = performance.now()
    let sel = ''
    const sourceEl = activeSourceTextarea()
    if (sourceEl) {
      const ta = sourceEl
      if (ta.selectionStart !== ta.selectionEnd) sel = ta.value.slice(ta.selectionStart, ta.selectionEnd)
    } else {
      const view = richView()
      const s = view?.state?.selection
      if (view && s && !s.empty) sel = view.state.doc.textBetween(s.from, s.to, '\n')
    }
    // Skip giant multi-line selections (would flood the input).
    if (sel.length > 200) sel = ''
    setFind((f) => ({ ...f, open: true, query: sel || f.query }))
    if (sel) runFind(sel)
    requestAnimationFrame(() => {
      const ref = focusReplace ? replaceInputRef : findInputRef
      ref.current?.focus()
      ref.current?.select()
    })
  }, [runFind, activeId])

  return { find, setFind, findInputRef, replaceInputRef, replaceRef, runFind, stepFind, closeFind, applyReplace, openFind, findNavAtRef }
}

// Index of the first find Range at or after the rich caret (-1 if none).
function rangeIndexAtCaret(ranges, view) {
  try {
    const at = view?.domAtPos(view.state.selection.from)
    if (!at) return -1
    return ranges.findIndex((range) => range.comparePoint(at.node, at.offset) <= 0)
  } catch {
    return -1
  }
}
