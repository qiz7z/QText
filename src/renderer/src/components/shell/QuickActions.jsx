import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../icons.jsx'
import { blockById, SELECTION_BLOCK_IDS } from '../../blocks.js'
import { INSERT_COMMANDS } from '../../lib/commands/command-definitions.js'
import { keybindingMatchesEvent } from '../../lib/commands/keybinding-normalize.js'
import { currentShortcutPlatform, getCommandShortcut } from '../../lib/commands/shortcut-labels.js'
import '../../styles/quick-actions.css'

const isList = ({ insertType }) => ['bullet', 'ordered', 'task'].includes(insertType)
const groups = [
  ['quick.insert', INSERT_COMMANDS.filter((item) => !isList(item))],
  ['slash.list', INSERT_COMMANDS.filter(isList)],
  ['quick.format', SELECTION_BLOCK_IDS.map((blockId) => ({
    id: blockById(blockId).commandId, blockId, titleKey: `block.${blockId}`
  }))]
]

export default function QuickActions({ t, effectiveKeybindings, documentId, disabledReason, getEditor, onConfigure }) {
  const trigger = useRef(null)
  const panel = useRef(null)
  const [anchor, setAnchor] = useState(null)
  const title = t('quick.title')

  useEffect(() => { setAnchor(null) }, [documentId, disabledReason])
  useLayoutEffect(() => {
    if (!anchor) return
    const close = () => setAnchor(null)
    const first = panel.current.querySelector('.quick-action:enabled') || panel.current.querySelector('.quick-configure')
    first.focus({ preventScroll: true })
    window.addEventListener('resize', close)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('resize', close)
      window.removeEventListener('blur', close)
    }
  }, [anchor])

  const open = () => {
    const rect = trigger.current.getBoundingClientRect()
    const width = Math.min(304, window.innerWidth - 16)
    setAnchor({
      previous: document.activeElement,
      style: {
        width,
        left: Math.max(8, Math.min(rect.left + (rect.width - width) / 2, window.innerWidth - width - 8)),
        top: rect.bottom + 6,
        maxHeight: window.innerHeight - rect.bottom - 14
      }
    })
  }
  const dismiss = () => {
    setAnchor(null)
    anchor.previous?.focus({ preventScroll: true })
  }
  const followPointer = (event) => {
    const button = event.target.closest('button:enabled')
    if (button && button !== document.activeElement) button.focus({ preventScroll: true })
  }
  const onKeyDown = (event) => {
    if (event.isComposing) return
    if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
      event.preventDefault()
      if (!event.repeat) event.target.click()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      dismiss()
      return
    }
    // A user can also press the displayed binding with the panel open.
    if (event.key !== 'Tab') {
      const match = [...panel.current.querySelectorAll('.quick-action:enabled')].find((button) =>
        keybindingMatchesEvent(effectiveKeybindings[button.dataset.command]?.[0], event, currentShortcutPlatform()))
      if (match) {
        event.preventDefault()
        if (!event.repeat) match.click()
        return
      }
    }
    if (event.ctrlKey || event.metaKey || event.altKey || !['ArrowUp', 'ArrowDown', 'Home', 'End', 'Tab'].includes(event.key)) return
    event.preventDefault()
    const buttons = [...panel.current.querySelectorAll('button:enabled')]
    const delta = event.key === 'ArrowUp' || (event.key === 'Tab' && event.shiftKey) ? -1 : 1
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
      : (buttons.indexOf(document.activeElement) + delta + buttons.length) % buttons.length
    buttons[next].focus()
  }
  const editor = anchor && !disabledReason ? getEditor() : null
  const view = editor?.getView()
  const reason = disabledReason || (!view?.editable || !view.dom.offsetParent ? 'quick.unavailable' : null)
  const at = view?.state.selection.$from
  const canFormat = at?.depth === 1 && ['paragraph', 'heading'].includes(at.parent.type.name)
  const run = ({ insertType, blockId }) => {
    if (reason || !view.editable || !view.dom.offsetParent || getEditor() !== editor) return
    setAnchor(null)
    if (insertType) editor.quickInsert(insertType)
    else if (canFormat) editor.setBlock(blockId, null, true)
  }

  return (
    <>
      <button
        ref={trigger}
        className={`icon-btn drag-no quick-trigger${anchor ? ' active' : ''}`}
        title={title} aria-label={title} aria-haspopup="dialog" aria-expanded={!!anchor}
        onMouseDown={(event) => event.preventDefault()}
        onClick={anchor ? dismiss : open}
      >
        <Icon name="keyboard" size={18} />
      </button>
      {anchor && createPortal(
        <div className="menu-backdrop" onMouseDown={(event) => {
          if (event.target !== event.currentTarget) return
          event.preventDefault()
          dismiss()
        }}>
          <div ref={panel} className="quick-actions" role="dialog" aria-label={title}
            style={anchor.style} onKeyDown={onKeyDown} onPointerMove={followPointer}>
            <div className="quick-header">
              <strong>{title}</strong>
              <button className="quick-configure" title={t('settings.keyboard')} onClick={() => {
                setAnchor(null)
                onConfigure()
              }}>{t('quick.configure')}<Icon name="chevron-right" size={13} /></button>
            </div>
            {reason && <p className="quick-note">{t(reason)}</p>}
            {groups.map(([label, items]) => (
              <div key={label} className="quick-group" role="group" aria-label={t(label)}>
                <div className="quick-label">{t(label)}</div>
                {items.map((item) => {
                  const { id, titleKey, insertType, blockId } = item
                  const shortcut = getCommandShortcut(id, effectiveKeybindings)
                  const slash = insertType || (blockId === 'paragraph' ? 'text' : blockId)
                  return (
                    <button key={id} className="quick-action" data-command={id}
                      disabled={!!reason || (!!blockId && !canFormat)} onClick={() => run(item)}>
                      <span className="quick-icon" aria-hidden="true">
                        {insertType ? <Icon name={insertType === 'bullet' ? 'list' : insertType} /> : blockById(blockId).short}
                      </span>
                      {t(titleKey)}
                      {shortcut ? <kbd>{shortcut}</kbd> : <code>/{slash}</code>}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>, trigger.current.closest('.app')
      )}
    </>
  )
}
