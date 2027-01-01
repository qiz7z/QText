import { useLayoutEffect, useRef } from 'react'

// Scrollspy changes only the active class; row geometry changes when the
// heading/fold structure, panel size or fonts change. Measure at those
// boundaries, never from an active-index-only render (which would force the
// entire editor's pending style/layout work into the scroll handler).
export function useOutlineAutoFollow({ panelRef, activeRef, endpadRef, activeIndex, headings, collapsed, loading, docKey }) {
  const activeIndexRef = useRef(activeIndex)
  const geometryRef = useRef(null)
  const followedRef = useRef(null)
  activeIndexRef.current = activeIndex

  const follow = (force = false) => {
    const panel = panelRef.current
    const element = activeRef.current
    const geometry = geometryRef.current
    const index = activeIndexRef.current
    if (!panel || !element || !geometry || index < 0) return
    if (!force && followedRef.current === element) return
    const row = geometry.rows.get(element)
    if (!row || !geometry.height) return
    followedRef.current = element
    const top = row.top - geometry.scrollTop
    const margin = geometry.height * 0.25
    if (top < margin || top + row.height > geometry.height - margin) {
      const nextTop = Math.max(0, row.top + row.height / 2 - geometry.height / 2)
      geometry.scrollTop = nextTop
      panel.scrollTop = nextTop
    }
  }

  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const measure = () => {
      const height = panel.clientHeight
      const pad = endpadRef.current
      if (pad) {
        const value = Math.max(0, Math.round(height / 2) - 24) + 'px'
        if (pad.style.height !== value) pad.style.height = value
      }
      const top = panel.getBoundingClientRect().top
      const scrollTop = panel.scrollTop
      const rows = new WeakMap()
      for (const row of panel.querySelectorAll('.outline-item')) {
        const rect = row.getBoundingClientRect()
        rows.set(row, { top: rect.top - top + scrollTop, height: rect.height })
      }
      geometryRef.current = { height, rows, scrollTop }
      follow(true)
    }
    // Read the actual scroll offset only on scroll/measurement boundaries.
    // Even scrollTop is a layout-forcing getter after React updates .active.
    const onScroll = () => {
      if (geometryRef.current) geometryRef.current.scrollTop = panel.scrollTop
    }
    panel.addEventListener('scroll', onScroll, { passive: true })
    // Initial ResizeObserver delivery runs after layout. Measuring here during
    // React's layout effect would synchronously lay out the newly shown editor.
    const observer = new ResizeObserver(measure)
    observer.observe(panel)
    const firstRow = panel.querySelector('.outline-item')
    if (firstRow) observer.observe(firstRow)
    document.fonts?.addEventListener('loadingdone', measure)
    return () => {
      observer.disconnect()
      panel.removeEventListener('scroll', onScroll)
      document.fonts?.removeEventListener('loadingdone', measure)
      geometryRef.current = null
      followedRef.current = null
    }
  }, [headings, collapsed, loading, docKey])

  useLayoutEffect(() => { follow() }, [activeIndex])
}
