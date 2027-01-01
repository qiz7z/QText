import { randomUUID } from 'node:crypto'

// Quit is a transaction, not a broadcast-and-hope: every original document
// window must answer, remain locked and pass a final verification before exit.
export function createQuitCoordinator({ participants, send, onCancel = () => {}, timeoutMs = 4000, saveTimeoutMs = 300000 }) {
  let session = null
  const requests = new Map()
  const current = (s) => session === s && participants().length === s.targets.length && s.targets.every((e) => participants().some((n) => n.wcId === e.wcId && n.ready))
  function cancel() {
    const s = session
    if (!s) return
    session = null
    for (const [token, request] of requests) {
      clearTimeout(request.timer)
      requests.delete(token)
      request.resolve({ ok: false })
    }
    for (const target of s.targets) send(target, 'app-quit-prepare', { action: 'release', sessionToken: s.token })
    onCancel()
  }
  function request(s, entry, action) {
    if (!current(s)) return Promise.resolve({ ok: false })
    const token = randomUUID()
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        requests.delete(token)
        resolve({ ok: false })
      }, action === 'save' ? saveTimeoutMs : timeoutMs)
      requests.set(token, { resolve, timer, wcId: entry.wcId, sessionToken: s.token })
      send(entry, 'app-quit-prepare', { token, sessionToken: s.token, action })
    })
  }
  function reply(entry, info) {
    const request = requests.get(info?.token)
    if (!entry || !request || request.wcId !== entry.wcId || request.sessionToken !== info?.sessionToken) return
    requests.delete(info.token)
    clearTimeout(request.timer)
    // Never trust an absent/malformed dirty report as a clean window.
    const valid = info.ok === true && Array.isArray(info.documents) && info.documents.length <= 10000 && info.documents.every((d) => typeof d?.id === 'string' && d.id.length < 256 && typeof d.title === 'string' && d.title.length < 4096)
    request.resolve(valid ? { ok: true, documents: info.documents.map(({ id, title }) => ({ id, title })) } : { ok: false })
  }
  async function prepare() {
    if (session) return { ok: false }
    const s = { token: randomUUID(), targets: [...participants()], snapshots: new Map(), saving: false }
    session = s
    const results = await Promise.all(s.targets.map((e) => request(s, e, 'inspect')))
    if (!current(s) || results.some((r) => !r.ok)) {
      cancel()
      return { ok: false }
    }
    results.forEach((r, i) => s.snapshots.set(s.targets[i].wcId, new Set(r.documents.map((d) => d.id))))
    const documents = results.flatMap((r) => r.documents)
    return { ok: true, token: s.token, dirty: documents.length, documents }
  }
  async function save(token) {
    const s = session
    if (!s || s.token !== token || s.saving || !current(s)) return { ok: false }
    s.saving = true
    // One native Save As dialog at a time, owned by its document window.
    for (const entry of s.targets) {
      const result = await request(s, entry, 'save')
      if (!result.ok || result.documents.length || !current(s)) {
        if (session === s) cancel()
        return { ok: false }
      }
    }
    s.saving = false
    return { ok: true }
  }
  async function verify(token, saved) {
    const s = session
    if (!s || s.token !== token || s.saving || !current(s)) return false
    const results = await Promise.all(s.targets.map((e) => request(s, e, 'verify')))
    const ok = current(s) && results.every((r, i) => r.ok && (saved ? !r.documents.length : r.documents.every((d) => s.snapshots.get(s.targets[i].wcId)?.has(d.id))))
    if (!ok && session === s) cancel()
    return ok
  }
  return { prepare, save, verify, reply, cancel, active: () => !!session, participantGone: (wcId) => { if (session?.targets.some((e) => e.wcId === wcId)) cancel() } }
}
