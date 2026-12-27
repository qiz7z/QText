const paths = {
  'chevron-right': 'M9 18l6-6-6-6',
  'chevron-left': 'M15 18l-6-6 6-6',
  external: 'M14 4h6v6 M20 4l-9 9 M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4',
  'chevron-down': 'M6 9l6 6 6-6',
  'chevron-up': 'M18 15l-6-6-6 6',
  'grip-vertical': 'M9 5h.01 M15 5h.01 M9 12h.01 M15 12h.01 M9 19h.01 M15 19h.01',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6',
  'file-plus': 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M12 12v6 M9 15h6',
  folder: 'M2.4 7Q2.4 4 5.4 4H8.5Q9.6 4 10.4 4.9L12 6.6H18.5Q21.6 6.6 21.6 9.7V16.5Q21.6 20 18.1 20H5.9Q2.4 20 2.4 16.5ZM2.6 10H21.4',
  'folder-open': 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2H3z M3 9h18l-2 9H5z',
  'folder-plus': 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M12 11v6 M9 14h6',
  collapse: 'M4 9h6V3 M20 15h-6v6 M14 10l7-7 M3 21l7-7',
  expand: 'M3.5 9V6.5Q3.5 3.5 6.5 3.5H9M15 3.5H17.5Q20.5 3.5 20.5 6.5V9M20.5 15V17.5Q20.5 20.5 17.5 20.5H15M9 20.5H6.5Q3.5 20.5 3.5 17.5V15',
  shrink: 'M4 14h6v6 M20 10h-6V4 M14 10l7-7 M3 21l7-7',
  plus: 'M12 5v14 M5 12h14',
  close: 'M18 6 6 18 M6 6l12 12',
  alert: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z M12 9v4 M12 17h.01',
  message: 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
  check: 'M20 6 9 17l-5-5',
  'win-min': 'M6 12h12',
  'win-max': 'M6 6h12v12H6z',
  'win-restore': 'M8 8h8v8H8z M10 8V6h8v8h-2',
  'gtk-min': 'M5 12h14',
  'gtk-max': 'M4 4h16v16H4z',
  'gtk-restore': 'M7 7h10v10H7z M9 7V5h10v10h-2',
  sparkle: 'M12 3l1.7 6.3L20 11l-6.3 1.7L12 19l-1.7-6.3L4 11l6.3-1.7z',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 16v-4 M12 8h.01',
  sidebar: 'M6.5 3.8H17.5Q21.5 3.8 21.5 7.8V16.2Q21.5 20.2 17.5 20.2H6.5Q2.5 20.2 2.5 16.2V7.8Q2.5 3.8 6.5 3.8ZM9 4V20M5.6 8H5.9M5.6 11H5.9',
  columns: 'M6.5 3.8H17.5Q21.5 3.8 21.5 7.8V16.2Q21.5 20.2 17.5 20.2H6.5Q2.5 20.2 2.5 16.2V7.8Q2.5 3.8 6.5 3.8ZM12 4.1V19.9',
  'panel-left-close': 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 3v18 M16 15l-3-3 3-3',
  'panel-left-open': 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 3v18 M14 9l3 3-3 3',
  outline: 'M3 5H21M9 12H20M9 19H16M4 10.5V17Q4 19 6 19H9M4 12H6',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M12 1v2 M12 21v2 M4.2 4.2l1.4 1.4 M18.4 18.4l1.4 1.4 M1 12h2 M21 12h2 M4.2 19.8l1.4-1.4 M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  search: 'M17.7 10.4A7.3 7.3 0 1 1 3.1 10.4A7.3 7.3 0 1 1 17.7 10.4ZM15.8 15.8L21.1 21.1',
  'search-plus': 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.3-4.3 M11 8v6 M8 11h6',
  'search-minus': 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.3-4.3 M8 11h6',
  replace: 'M3 8h14 M14 5l3 3-3 3 M21 16H7 M10 13l-3 3 3 3',
  link: 'M11.1 6.4L13.3 4.2A4.6 4.6 0 1 1 19.8 10.7L17.6 12.9M12.9 17.6L10.7 19.8A4.6 4.6 0 1 1 4.2 13.3L6.4 11.1M8.3 15.7L15.7 8.3',
  quote: 'M9.7 12H3.1V5.2H9.7V12C9.7 16.5 7.9 18.6 3.8 19.6M21 12H14.4V5.2H21V12C21 16.5 19.2 18.6 15.1 19.6',
  code: 'M6.6 7.5L2.2 12L6.6 16.5M17.4 7.5L21.8 12L17.4 16.5M14.4 4L9.6 20',
  save: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z M17 21v-8H7v8 M7 3v5h8',
  review:
    'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h5 M8 17h4 M15 13h5v4a2 2 0 0 1-2 2h-1l-3 2v-6a2 2 0 0 1 2-2z M16 16l1 1 2-2',
  keyboard: 'M5.5 5H18.5Q22 5 22 8.5V15.5Q22 19 18.5 19H5.5Q2 19 2 15.5V8.5Q2 5 5.5 5ZM6 9H6.1M10 9H10.1M14 9H14.1M18 9H18.1M6 12H6.1M10 12H10.1M14 12H14.1M18 12H18.1M8.5 15.2H15.5',
  table: 'M6.5 3.8H17.5Q21.5 3.8 21.5 7.8V16.2Q21.5 20.2 17.5 20.2H6.5Q2.5 20.2 2.5 16.2V7.8Q2.5 3.8 6.5 3.8ZM2.8 9.3H21.2M2.8 14.8H21.2M9.5 9.4V20',
  math: 'M20 5Q16 2 14.2 6L10.2 18Q8.7 22 4 19M6 10H18',
  mermaid: 'M8 3H16V8H8ZM2 16H9V21H2ZM15 16H22V21H15ZM12 8V12M5.5 16V12H18.5V16',
  divider: 'M3 12h18',
  ordered: 'M9 6h12 M9 12h12 M9 18h12 M3 5l1-1v4 M3 11a1 1 0 1 1 2 0l-2 3h2 M3 16h2l-1.5 2a1 1 0 1 1 0 2',
  task: 'M20.3 12.6V16.3Q20.3 20.5 16.1 20.5H7.7Q3.5 20.5 3.5 16.3V7.9Q3.5 3.7 7.7 3.7H14M8.1 10.8L12 14.7L21.2 5.5',
  command: 'M8.6 8.6H5.8A2.8 2.8 0 1 1 8.6 5.8V18.2A2.8 2.8 0 1 1 5.8 15.4H18.2A2.8 2.8 0 1 1 15.4 18.2V5.8A2.8 2.8 0 1 1 18.2 8.6Z',
  heading: 'M6 4v16 M18 4v16 M6 12h12',
  menu: 'M3 6h18 M3 12h18 M3 18h18',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3 M5 10h14v11H5z M12 14v3',
  book: 'M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z',
  unlock: 'M8 10V7a4 4 0 0 1 7.7-1.5 M5 10h14v11H5z M12 14v3',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  share: 'M3.5 13V16.5Q3.5 20.5 7.5 20.5H16.5Q20.5 20.5 20.5 16.5V13M12 14V2.9M7.4 7.5L12 2.9L16.6 7.5',
  settings: 'M4 21v-7 M4 10V3 M12 21v-9 M12 8V3 M20 21v-5 M20 12V3 M1 14h6 M9 8h6 M17 16h6',
  gear: 'M10.66 2.49Q10.77 1.98 11.3 1.92L12.7 1.92Q13.23 1.98 13.34 2.49L13.82 4.11L16.29 5.13L17.78 4.33Q18.22 4.04 18.63 4.38L19.62 5.37Q19.96 5.78 19.67 6.22L18.87 7.71L19.89 10.18L21.51 10.66Q22.02 10.77 22.08 11.3L22.08 12.7Q22.02 13.23 21.51 13.34L19.89 13.82L18.87 16.29L19.67 17.78Q19.96 18.22 19.62 18.63L18.63 19.62Q18.22 19.96 17.78 19.67L16.29 18.87L13.82 19.89L13.34 21.51Q13.23 22.02 12.7 22.08L11.3 22.08Q10.77 22.02 10.66 21.51L10.18 19.89L7.71 18.87L6.22 19.67Q5.78 19.96 5.37 19.62L4.38 18.63Q4.04 18.22 4.33 17.78L5.13 16.29L4.11 13.82L2.49 13.34Q1.98 13.23 1.92 12.7L1.92 11.3Q1.98 10.77 2.49 10.66L4.11 10.18L5.13 7.71L4.33 6.22Q4.04 5.78 4.38 5.37L5.37 4.38Q5.78 4.04 6.22 4.33L7.71 5.13L10.18 4.11ZM15.3 12.1A3.3 3.3 0 1 1 8.7 12.1A3.3 3.3 0 1 1 15.3 12.1Z',
  width: 'M4 5v14 M20 5v14 M8 12h8 M10 9l-3 3 3 3 M14 9l3 3-3 3',
  'text-size': 'M4 7V4h16v3 M9 20h6 M12 4v16',
  stats: 'M3 21h18 M7 21V11 M12 21V4 M17 21v-7',
  image: 'M7 3.5H17Q21 3.5 21 7.5V16.5Q21 20.5 17 20.5H7Q3 20.5 3 16.5V7.5Q3 3.5 7 3.5ZM3.5 17.9L7.3 14.1Q8.4 13 9.6 14.1L11.5 16L16.4 10.9Q17.8 9.5 19.1 10.9L21 12.8M10 9A1.5 1.5 0 1 1 7 9A1.5 1.5 0 1 1 10 9Z',
  monitor: 'M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M8 22h8 M12 18v4',
  smartphone: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z M11 18h2',
  paperclip: 'M21.4 11.6l-8.5 8.5a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M3 12h18 M12 3a14 14 0 0 1 0 18 M12 3a14 14 0 0 0 0 18',
  cloud: 'M17.5 19H9a7 7 0 1 1 6.7-9 5.5 5.5 0 0 1 1.8 9z',
  refresh: 'M20 11a8.1 8.1 0 0 0-15.5-2M4 5v4h4 M4 13a8.1 8.1 0 0 0 15.5 2M20 19v-4h-4',
  upload: 'M12 19V5 M7 10l5-5 5 5 M5 19v2h14v-2',
  download: 'M12 5v14 M7 14l5 5 5-5 M5 19v2h14v-2',
  pin: 'M10 4.5L12 2.5L21.5 12L19.5 14L17 13.6L13.7 16.9L13.8 20L4 10.2L7.1 10.3L10.4 7ZM9 15L3 21',
  history: 'M3 10A9 9 0 1 1 4.8 17M2.8 4.8V10H8M12 7.5V12L15.2 14.1',
  trash: 'M4 7h16 M10 11v6 M14 11v6 M9 7V4h6v3 M6 7l1 14h10l1-14',
  list: 'M9 6h12 M9 12h12 M9 18h12 M4 6h.01 M4 12h.01 M4 18h.01',
  github: 'M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4 M9 18c-4.51 2-5-2-7-2',
  pencil: 'M12 20h9 M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z',
  copy: 'M20 9h-9a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2z M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'
}

// Secondary shapes are tinted with the same theme colour as the outline.
const tints = {
  columns: 'M12 4H18Q21.5 4 21.5 8V16Q21.5 20.2 17.5 20.2H12Z',
  command: 'M8.6 8.6H15.4V15.4H8.6Z',
  mermaid: 'M8 3H16V8H8ZM2 16H9V21H2ZM15 16H22V21H15Z',
  share: 'M3.5 15.6H20.5V16.5Q20.5 20.5 16.5 20.5H7.5Q3.5 20.5 3.5 16.5Z',
  folder: 'M2.5 10H21.5V17Q21.5 20 18 20H6Q2.5 20 2.5 17Z',
  gear: 'M15.3 12.1A3.3 3.3 0 1 1 8.7 12.1A3.3 3.3 0 1 1 15.3 12.1Z',
  history: 'M12 3A9 9 0 0 1 19.5 17L12 12Z',
  image: 'M3.5 17.9L8.5 13L11.5 16L17.8 10L21 12.8V17Q21 20.5 17 20.5H7Q4 20.5 3.5 17.9Z',
  keyboard: 'M2 12H22V16Q22 19 19 19H5Q2 19 2 16Z',
  pin: 'M7 10.4L10.5 7L10 4.5L12 2.5L21.5 12L19.5 14L17 13.6L13.7 17Z',
  quote: 'M3.1 5.2H9.7V12H3.1ZM14.4 5.2H21V12H14.4Z',
  search: 'M17.7 10.4A7.3 7.3 0 1 1 3.1 10.4A7.3 7.3 0 1 1 17.7 10.4Z',
  sidebar: 'M9 4V20H6Q2.5 20 2.5 16V8Q2.5 4 6 4Z',
  table: 'M2.5 9.3V7.8Q2.5 3.8 6.5 3.8H17.5Q21.5 3.8 21.5 7.8V9.3Z',
  task: 'M20.3 12.6V16.3Q20.3 20.5 16.1 20.5H7.7Q3.5 20.5 3.5 16.3V7.9Q3.5 3.7 7.7 3.7H14L19 7.7L12 14.7Z'
}

// SVG markup string for the same icons, for contexts that build DOM via
// createElement (e.g. the review card widget) rather than JSX.
export function iconMarkup(name, { size = 16, strokeWidth = 1.8 } = {}) {
  const d = paths[name]
  if (!d) return ''
  const tint = tints[name] ? `<path d="${tints[name]}" fill="currentColor" fill-opacity=".14" stroke="none"/>` : ''
  const segs = d
    .split(' M')
    .map((seg, i) => (i === 0 ? seg : 'M' + seg))
    .map((s) => `<path fill="none" d="${s}"/>`)
    .join('')
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${tint}${segs}</svg>`
}

export function Icon({ name, size = 16, className = '', strokeWidth = 1.8, style }) {
  const d = paths[name]
  if (!d) return null
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
      aria-hidden="true"
    >
      {tints[name] && <path d={tints[name]} fill="currentColor" fillOpacity={0.14} stroke="none" />}
      {d.split(' M').map((seg, i) => (
        <path key={i} d={(i === 0 ? seg : 'M' + seg)} />
      ))}
    </svg>
  )
}
