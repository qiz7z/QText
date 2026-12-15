import { useEffect, useRef, useState } from 'react'
import { copyToClipboard } from '../ui.js'
import { Icon } from './icons.jsx'
import { SYNC_REPORT_EVENT } from '../lib/sync-diagnostics.js'

// Keep the report local. Copy only the text the user has reviewed and edited.
export default function SyncReportDialog({ t }) {
  const [text, setText] = useState(null)
  const [status, setStatus] = useState('')
  const [expanded, setExpanded] = useState(false)
  const dialogRef = useRef(null)
  const areaRef = useRef(null)

  useEffect(() => {
    const onOpen = (event) => {
      let report = ''
      try {
        report = event.detail?.build?.() || ''
      } catch (error) {
        report = `详情生成失败：${error?.message || error}`
      }
      setStatus('')
      setExpanded(false)
      setText(report)
    }
    window.addEventListener(SYNC_REPORT_EVENT, onOpen)
    return () => window.removeEventListener(SYNC_REPORT_EVENT, onOpen)
  }, [])

  // Focus the dialog when it opens (Esc closes); the text box once expanded.
  useEffect(() => {
    if (text != null) dialogRef.current?.focus()
  }, [text == null])
  useEffect(() => {
    if (!expanded) return
    const area = areaRef.current
    if (!area) return
    area.focus()
    area.setSelectionRange(0, 0)
    area.scrollTop = 0
  }, [expanded])

  if (text == null) return null
  const close = () => setText(null)
  const lines = text.split('\n').length
  const copyReport = async () => {
    setStatus(await copyToClipboard(text) ? t('syncReport.copied') : t('syncReport.copyFailed'))
  }

  return (
    <>
      <div className="hm-sync-report-backdrop" onMouseDown={close} />
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="hm-sync-report"
        role="dialog"
        aria-modal="true"
        aria-label={t('syncReport.title')}
        onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); close() } }}
      >
        <button className="hm-sync-report-x" onClick={close} title={t('syncReport.close')} aria-label={t('syncReport.close')}>
          <Icon name="close" size={14} />
        </button>
        <div className="hm-sync-report-title">{t('syncReport.title')}</div>
        <p className="hm-sync-report-note">{t('syncReport.note')}</p>

        <div className="hm-sync-report-send">
          <button className="hm-sync-report-btn primary" data-sync-report="copy" onClick={copyReport}>
            {t('syncReport.copy')}
          </button>
        </div>

        <button className={`hm-sync-report-toggle${expanded ? ' open' : ''}`} data-sync-report="toggle" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
          <Icon name="chevron-right" size={13} />
          {t('syncReport.showContent', { lines })}
        </button>
        {expanded && (
          <textarea
            ref={areaRef}
            className="hm-sync-report-text"
            value={text}
            spellCheck={false}
            onChange={(event) => setText(event.target.value)}
          />
        )}

        <div className={`hm-sync-report-status${status ? ' show' : ''}${status === t('syncReport.copyFailed') ? ' error' : ''}`} role="status">
          {status && status !== t('syncReport.copyFailed') && <Icon name="check" size={13} />}
          <span>{status}</span>
        </div>
      </div>
    </>
  )
}
