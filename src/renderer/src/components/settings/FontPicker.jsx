import { useEffect, useRef, useState } from 'react'

export default function FontPicker({ label, value, placeholder, fonts, quickOptions = [], onLoadFonts, onChange, onHover, footer, t }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const rootRef = useRef(null)
  const searchRef = useRef(null)
  const onHoverRef = useRef(onHover)
  const onLoadFontsRef = useRef(onLoadFonts)

  useEffect(() => {
    onHoverRef.current = onHover
  }, [onHover])

  useEffect(() => {
    onLoadFontsRef.current = onLoadFonts
  }, [onLoadFonts])

  useEffect(() => {
    if (!open) {
      onHoverRef.current?.(null)
      return
    }
    onLoadFontsRef.current?.()
    setQ('')
    requestAnimationFrame(() => searchRef.current?.focus())
    const onDown = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const query = q.trim().toLowerCase()
  const quick = quickOptions.filter((option) =>
    !query || `${option.label} ${option.value}`.toLowerCase().includes(query)
  )
  const quickNames = new Set(quickOptions.flatMap((option) => [option.label, option.value].map((name) => name.toLowerCase())))
  const list = (fonts || []).filter((f) => !quickNames.has(f.toLowerCase()) && (!query || f.toLowerCase().includes(query)))
  const shown = list.slice(0, 200)
  const currentLabel = quickOptions.find((option) => option.value === value)?.label || value
  const pick = (v) => {
    onChange(v)
    setOpen(false)
    onHover?.(null)
  }

  return (
    <div className="settings-font-row" ref={rootRef}>
      <span className="settings-font-label">{label}</span>
      <button
        type="button"
        className={`settings-font-field${open ? ' open' : ''}${value ? ' has-value' : ''}`}
        onClick={() => setOpen(!open)}
      >
        <span className="settings-font-now" style={{ fontFamily: value ? `'${value}'` : 'inherit' }}>
          {currentLabel || placeholder}
        </span>
        <span className={`settings-font-caret${open ? ' up' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="settings-font-menu" onMouseLeave={() => onHover?.(null)}>
          <input
            ref={searchRef}
            className="settings-font-search"
            type="text"
            spellCheck={false}
            placeholder={t('settings.fontSearch')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="settings-font-list">
            <button
              type="button"
              className={`settings-font-option${value ? '' : ' active'}`}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => onHover?.('')}
              onClick={() => pick('')}
            >
              <span className="settings-font-name" title={t('settings.fontDefault')}>{t('settings.fontDefault')}</span>
            </button>
            {quick.map((option) => (
              <button
                type="button"
                key={option.value}
                className={`settings-font-option${option.value === value ? ' active' : ''}`}
                title={option.label}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => onHover?.(option.value)}
                onClick={() => pick(option.value)}
              >
                <span className="settings-font-name">{option.label}</span>
              </button>
            ))}
            {shown.map((f) => (
              <button
                type="button"
                key={f}
                className={`settings-font-option${f === value ? ' active' : ''}`}
                title={f}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => onHover?.(f)}
                onClick={() => pick(f)}
              >
                <span className="settings-font-name">{f}</span>
              </button>
            ))}
            {list.length > shown.length && (
              <div className="settings-font-more">{t('settings.fontMore', { n: list.length - shown.length })}</div>
            )}
            {!list.length && !quick.length && <div className="settings-font-empty">{t('settings.fontEmpty')}</div>}
          </div>
          {footer && <div className="settings-font-footer">{footer}</div>}
        </div>
      )}
    </div>
  )
}
