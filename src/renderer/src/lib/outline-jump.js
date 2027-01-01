// A cancellable, editor-scoped jump. Fold reveal updates can land after the
// click handler: a hidden heading's zero rectangle is never a scroll target.
export function startOutlineJump(host, resolveHeading, onDone = () => {}) {
  let heading = resolveHeading()
  const previousAnchor = host.style.overflowAnchor
  const previousBehavior = host.style.scrollBehavior
  host.style.overflowAnchor = 'none'
  host.style.scrollBehavior = 'auto'
  const deadline = performance.now() + 2600
  let frame = 0
  let timer = 0
  let stopped = false
  let stable = 0
  let lastTarget = null
  let animationStart = null
  const startTop = host.scrollTop
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  const stop = () => {
    if (stopped) return
    stopped = true
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    host.style.overflowAnchor = previousAnchor
    host.style.scrollBehavior = previousBehavior
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) host.removeEventListener(type, stop)
    onDone()
  }
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) host.addEventListener(type, stop, { passive: true })
  const measure = () => {
    if (!heading.getClientRects().length || heading.closest('.hm-fold-hidden')) return null
    const rect = heading.getBoundingClientRect()
    if (!rect.height) return null
    const raw = host.scrollTop + rect.top - host.getBoundingClientRect().top - host.clientTop - 12
    return Math.max(0, Math.min(raw, host.scrollHeight - host.clientHeight))
  }
  const tick = () => {
    if (stopped) return
    if (!host.isConnected || !host.offsetParent || performance.now() > deadline) return stop()
    if (!heading?.isConnected) heading = resolveHeading()
    if (!heading) { frame = requestAnimationFrame(tick); return }
    const target = measure()
    if (target == null) {
      frame = requestAnimationFrame(tick)
      return
    }
    if (animationStart == null) animationStart = performance.now()
    const duration = reducedMotion ? 0 : Math.min(450, Math.max(160, Math.abs(target - startTop) / 8))
    const progress = duration ? Math.min(1, (performance.now() - animationStart) / duration) : 1
    if (progress < 1) {
      host.scrollTop = startTop + (target - startTop) * (1 - Math.pow(1 - progress, 3))
      frame = requestAnimationFrame(tick)
      return
    }
    // A single layout read per check, only while explicitly navigating. No
    // document-wide measurements and no scrollIntoView on outer containers.
    const aligned = Math.abs(host.scrollTop - target) < 2
    stable = aligned && lastTarget != null && Math.abs(lastTarget - target) < 2 ? stable + 1 : 0
    host.scrollTop = target
    lastTarget = target
    if (stable >= 2) return stop()
    timer = setTimeout(tick, 120)
  }
  frame = requestAnimationFrame(tick)
  return stop
}
