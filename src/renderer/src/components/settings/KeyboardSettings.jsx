import { useEffect, useMemo, useState } from 'react'
import { COMMAND_CATEGORIES, COMMAND_DEFINITIONS, getCommandTitle, isCommandAvailable } from '../../lib/commands/command-definitions.js'
import { slashHint } from '../../lib/commands/shortcut-labels.js'
import { Icon } from '../icons.jsx'
import { getConflictsForCommand } from '../../lib/commands/keybinding-conflicts.js'
import { eventToKeybinding, keybindingToDisplay } from '../../lib/commands/keybinding-normalize.js'
import { getReservedKeybindingReason } from '../../lib/commands/keybinding-reserved.js'

const CATEGORY_ORDER = [
  COMMAND_CATEGORIES.FILE,
  COMMAND_CATEGORIES.VIEW,
  COMMAND_CATEGORIES.EDITOR,
  COMMAND_CATEGORIES.REVIEW
]

function commandCategoryLabel(category, t) {
  return t(`settings.keyboard.category.${category}`)
}

function shortcutIssueMessage(issue, platform, t) {
  if (!issue) return ''
  if (issue.type === 'conflict') {
    return t('settings.keyboardConflict', {
      keys: keybindingToDisplay(issue.binding, platform),
      command: getCommandTitle(issue.conflicts[0].command || { id: issue.conflicts[0].commandId }, t)
    })
  }
  if (issue.type === 'reserved') {
    return t('settings.keyboardReserved', {
      keys: keybindingToDisplay(issue.binding, platform),
      reason: t(`settings.keyboardReserved.${issue.reason}`)
    })
  }
  return ''
}

export default function KeyboardSettings({
  effectiveKeybindings,
  keybindingState,
  onSetKeybindings,
  onResetCommand,
  onResetAll,
  globalShortcutStatus,
  t
}) {
  const platform = window.api?.platform || (navigator.platform?.toLowerCase().includes('mac') ? 'darwin' : 'win32')
  const caps = window.api?.capabilities || {}
  const commands = useMemo(
    () => COMMAND_DEFINITIONS.filter((command) => isCommandAvailable(command, caps)),
    [caps]
  )
  const [recordingId, setRecordingId] = useState(null)
  const [conflict, setConflict] = useState(null)
  const [reserved, setReserved] = useState(null)
  const [query, setQuery] = useState('')
  const [guide, setGuide] = useState(false)
  const [categoryFilter, setCategoryFilter] = useState('')
  const normalizedQuery = query.trim().toLowerCase()
  const matches = commands.filter((command) => {
    if (guide && categoryFilter && categoryFilter !== command.category) return false
    if (!normalizedQuery) return true
    const bindings = effectiveKeybindings?.[command.id] ?? command.defaultKeybindings
    return [
      command.id, commandCategoryLabel(command.category, t), getCommandTitle(command, t),
      slashHint(command), t(`shortcutHelp.${command.id}`),
      ...bindings, ...bindings.map((binding) => keybindingToDisplay(binding, platform))
    ].join(' ').toLowerCase().includes(normalizedQuery)
  })
  const switchMode = (next) => {
    setRecordingId(null)
    setConflict(null)
    setReserved(null)
    setGuide(next)
  }

  useEffect(() => {
    if (!recordingId) return
    const onKey = (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') {
        setRecordingId(null)
        setConflict(null)
        setReserved(null)
        return
      }
      if (event.key === 'Backspace' || event.key === 'Delete') {
        onSetKeybindings(recordingId, [])
        setRecordingId(null)
        setConflict(null)
        setReserved(null)
        return
      }
      const binding = eventToKeybinding(event, platform)
      if (!binding) return
      const reservedReason = getReservedKeybindingReason(binding, platform)
      if (reservedReason) {
        setReserved({ type: 'reserved', commandId: recordingId, binding, reason: reservedReason })
        setConflict(null)
        return
      }
      const conflicts = getConflictsForCommand(recordingId, [binding], effectiveKeybindings, platform)
      if (conflicts.length) {
        setConflict({ type: 'conflict', commandId: recordingId, binding, conflicts })
        setReserved(null)
        return
      }
      onSetKeybindings(recordingId, [binding])
      setRecordingId(null)
      setConflict(null)
      setReserved(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [effectiveKeybindings, onSetKeybindings, platform, recordingId])

  return (
    <section className="settings-block">
      <div className="settings-heading-row shortcut-mode-row">
        <div className="settings-segmented" role="group" aria-label={t('settings.keyboard')}>
          {[false, true].map((showGuide) => (
            <button type="button" key={String(showGuide)} aria-pressed={guide === showGuide}
              className={`settings-segmented-option${guide === showGuide ? ' active' : ''}`}
              onClick={() => switchMode(showGuide)}>
              <Icon name={showGuide ? 'book' : 'keyboard'} size={15} />
              {t(showGuide ? 'settings.keysGuide' : 'settings.keysEdit')}
            </button>
          ))}
        </div>
        {!guide && <button type="button" className="settings-link-btn" onClick={onResetAll}>
          {t('settings.keyboardResetAll')}
        </button>}
      </div>
      <p className="settings-block-desc">{t(guide ? 'settings.keysIntro' : 'settings.keyboardDesc')}</p>
      {conflict && (
        <div className="settings-shortcut-conflict" role="alert">
          {shortcutIssueMessage(conflict, platform, t)}
        </div>
      )}
      {reserved && (
        <div className="settings-shortcut-conflict" role="alert">
          {shortcutIssueMessage(reserved, platform, t)}
        </div>
      )}
      <input
        className="settings-input settings-shortcut-search"
        type="search"
        spellCheck={false}
        value={query}
        aria-label={t(guide ? 'settings.keysSearch' : 'settings.keyboardSearch')}
        placeholder={t(guide ? 'settings.keysSearch' : 'settings.keyboardSearch')}
        onChange={(event) => setQuery(event.target.value)}
      />
      {guide && (
        <div className="shortcut-categories">
          {['', ...CATEGORY_ORDER].map((category) => (
            <button type="button" key={category} aria-pressed={categoryFilter === category}
              onClick={() => setCategoryFilter(category)}>
              {category ? commandCategoryLabel(category, t) : t('settings.keysAll')}
            </button>
          ))}
        </div>
      )}
      <div className="settings-shortcuts">
        {CATEGORY_ORDER.map((category) => {
          const group = matches.filter((command) => command.category === category)
          if (!group.length) return null
          return (
            <div className="settings-shortcut-group" key={category}>
              <div className="settings-shortcut-group-title">{commandCategoryLabel(category, t)}</div>
              <div className="settings-shortcut-list">
                {group.map((command) => {
                  const bindings = effectiveKeybindings?.[command.id] || command.defaultKeybindings || []
                  const shown = bindings.map((binding) => keybindingToDisplay(binding, platform)).filter(Boolean)
                  if (guide) {
                    const slash = slashHint(command)
                    const failed = globalShortcutStatus?.unregistered?.includes(command.id)
                    return (
                      <div className="shortcut-guide-row" key={command.id} data-command={command.id}>
                        <div className="shortcut-guide-heading">
                          <strong>{getCommandTitle(command, t)}</strong>
                          {slash && <code>{slash}</code>}
                          {shown.length ? shown.map((label) => <kbd key={label}>{label}</kbd>)
                            : <span>{t('settings.keyboardUnassigned')}</span>}
                        </div>
                        <p>{t(`shortcutHelp.${command.id}`)}</p>
                        {failed && <div className="settings-shortcut-inline-error">{t('settings.keyboardGlobalShortcutFailed')}</div>}
                      </div>
                    )
                  }
                  const customized = Object.prototype.hasOwnProperty.call(keybindingState?.overrides || {}, command.id)
                  const configurable = command.configurable !== false
                  const rowIssue = conflict?.commandId === command.id ? conflict : reserved?.commandId === command.id ? reserved : null
                  const rowIssueMessage = shortcutIssueMessage(rowIssue, platform, t)
                  // OS-level commands are registered with globalShortcut in the
                  // main process; a combination the system or another app already
                  // owns comes back in `unregistered` instead of failing silently.
                  const isGlobal = command.globalAccelerator === true
                  const globalUnavailable = isGlobal && (globalShortcutStatus?.unregistered || []).includes(command.id)
                  const hasError = !!rowIssue || globalUnavailable
                  return (
                    <div className={`settings-shortcut-row${hasError ? ' has-error' : ''}`} key={command.id}>
                      <div className="settings-shortcut-title" data-badge={isGlobal ? t('settings.keyboardGlobalBadge') : undefined}>
                        {getCommandTitle(command, t)}
                      </div>
                      <div className="settings-shortcut-cell">
                        <div className="settings-shortcut-controls">
                          <button
                            type="button"
                            className={`settings-shortcut-recorder${recordingId === command.id ? ' recording' : ''}${hasError ? ' error' : ''}`}
                            disabled={!configurable}
                            aria-invalid={hasError ? 'true' : undefined}
                            aria-describedby={hasError ? `shortcut-error-${command.id}` : undefined}
                            onClick={() => {
                              if (!configurable) return
                              setRecordingId(command.id)
                              setConflict(null)
                              setReserved(null)
                            }}
                          >
                            {recordingId === command.id
                              ? t('settings.keyboardRecording')
                              : shown.length
                                ? shown.map((label) => <kbd key={label}>{label}</kbd>)
                                : <span className="settings-shortcut-empty">{t('settings.keyboardUnassigned')}</span>}
                          </button>
                          <button
                            type="button"
                            className="settings-shortcut-action"
                            disabled={!configurable}
                            onClick={() => onSetKeybindings(command.id, [])}
                            title={t('settings.keyboardClear')}
                          >
                            {t('settings.keyboardClear')}
                          </button>
                          {customized && configurable && (
                            <button
                              type="button"
                              className="settings-shortcut-action"
                              onClick={() => onResetCommand(command.id)}
                              title={t('settings.keyboardReset')}
                            >
                              {t('settings.keyboardReset')}
                            </button>
                          )}
                          {!configurable && <span className="settings-shortcut-fixed">{t('settings.keyboardFixed')}</span>}
                        </div>
                        {rowIssue && (
                          <div className="settings-shortcut-inline-error" id={`shortcut-error-${command.id}`} role="alert">
                            {rowIssueMessage}
                          </div>
                        )}
                        {globalUnavailable && (
                          <div className="settings-shortcut-inline-error" id={`shortcut-error-${command.id}`} role="alert">
                            {t('settings.keyboardGlobalShortcutFailed')}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
        {!matches.length && (
          <div className="settings-shortcut-no-results">{t('settings.keyboardNoResults')}</div>
        )}
      </div>
      {!guide && <p className="settings-shortcut-note">{t('settings.keyboardReadonlyNote')}</p>}
    </section>
  )
}
