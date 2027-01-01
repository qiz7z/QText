import { useEffect, useRef } from 'react'
import { isTabDirty } from '../lib/tab-state.js'
import { closeInProgress } from '../lib/confirm-unsaved.js'
import { holdForQuit, releaseQuitHold } from '../lib/quit-hold.js'

export function useQuitParticipant(options) {
  const { enabled } = options
  const latest = useRef(options)
  latest.current = options
  const held = useRef(null)
  const saving = useRef(false)
  useEffect(() => {
    if (!enabled) return undefined
    let alive = true
    const flush = () => {
      const { commitAllLive, flushPendingRichEdits, flushSession, tabsRef } = latest.current
      commitAllLive()
      flushPendingRichEdits()
      flushSession()
      return tabsRef.current.filter((tab) => tab.kind !== 'settings' && isTabDirty(tab)).map(({ id, title }) => ({ id, title }))
    }
    const off = window.api.onAppQuitPrepare?.(async ({ token, sessionToken, action } = {}) => {
      if (action === 'release') {
        if (held.current === sessionToken) {
          releaseQuitHold(sessionToken)
          held.current = null
        }
        return
      }
      if (!token || !sessionToken || !['inspect', 'save', 'verify'].includes(action)) return
      const { tRef, tabsRef, saveTab } = latest.current
      let ok = false
      let documents = []
      try {
        if (action === 'inspect' && !closeInProgress() && !saving.current) {
          held.current = sessionToken
          holdForQuit(sessionToken, tRef.current)
        }
        if (held.current === sessionToken) {
          documents = flush()
          ok = true
          if (action === 'save') {
            if (saving.current) throw new Error('A save is already in progress')
            saving.current = true
            for (const { id } of documents) {
              if (!alive || held.current !== sessionToken) { ok = false; break }
              const tab = tabsRef.current.find((t) => t.id === id)
              if (!tab?.path) await window.api.showForConfirm?.()
              const result = await saveTab(id)
              if (window.api.inputTraceEnabled) window.api.writeInputTrace?.({ kind: 'quit', step: 'participant-save', tab: id, result: result || null })
              if (!result?.ok) { ok = false; break }
            }
            documents = flush()
            ok = ok && !documents.length
          }
        }
      } catch (error) {
        console.error('Quit preparation failed', error)
        if (window.api.inputTraceEnabled) window.api.writeInputTrace?.({ kind: 'quit', step: 'participant-error', message: String(error?.message || error) })
        ok = false
      }
      if (action === 'save') saving.current = false
      if (alive) window.api.quitPrepared?.({ token, sessionToken, ok, documents })
    })
    return () => {
      alive = false
      off?.()
      releaseQuitHold(held.current)
      held.current = null
    }
  }, [enabled])
}
