import fs from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'

const MAX_ROOTS = 512
const MAX_PATH_LENGTH = 4096

const normalize = (path) => process.platform === 'win32' ? path.toLowerCase() : path
const isInside = (root, target) => {
  const rel = relative(root, target)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
}

async function canonicalTarget(path) {
  const absolute = resolve(path)
  try {
    return await fs.realpath(absolute)
  } catch (error) {
    if (error?.code !== 'ENOENT' && error?.code !== 'ENOTDIR') throw error
  }

  const suffix = []
  let current = absolute
  while (true) {
    const parent = dirname(current)
    if (parent === current) throw new Error('No existing parent for path.')
    suffix.unshift(current.slice(parent.length + (parent.endsWith(sep) ? 0 : 1)))
    current = parent
    try {
      const realParent = await fs.realpath(current)
      return resolve(realParent, ...suffix)
    } catch (error) {
      if (error?.code !== 'ENOENT' && error?.code !== 'ENOTDIR') throw error
    }
  }
}

export function createPathAccess({ storagePath = null, requestAccess = null } = {}) {
  const roots = new Set()
  let readyPromise = null
  let saveQueue = Promise.resolve()
  let promptQueue = Promise.resolve()
  const pendingAccess = new Map()
  const deniedAccess = new Map()

  const ready = () => {
    if (!readyPromise) {
      readyPromise = (async () => {
        if (!storagePath) return
        try {
          const parsed = JSON.parse(await fs.readFile(storagePath, 'utf8'))
          if (!Array.isArray(parsed)) return
          for (const item of parsed.slice(0, MAX_ROOTS)) {
            if (typeof item !== 'string' || !isAbsolute(item) || item.length > MAX_PATH_LENGTH) continue
            try {
              const real = await fs.realpath(item)
              const stat = await fs.stat(real)
              if (stat.isDirectory()) roots.add(real)
            } catch { /* stale grants are ignored */ }
          }
        } catch (error) {
          if (error?.code !== 'ENOENT') console.warn('path grants could not be loaded:', error?.message || error)
        }
      })()
    }
    return readyPromise
  }

  const persist = () => {
    if (!storagePath) return Promise.resolve()
    const snapshot = [...roots].slice(-MAX_ROOTS)
    saveQueue = saveQueue.catch(() => {}).then(async () => {
      await fs.mkdir(dirname(storagePath), { recursive: true })
      await fs.writeFile(storagePath, JSON.stringify(snapshot), { encoding: 'utf8', mode: 0o600 })
    })
    return saveQueue
  }

  const grant = async (path) => {
    await ready()
    if (typeof path !== 'string' || !path || path.length > MAX_PATH_LENGTH || !isAbsolute(path)) return false
    const real = await fs.realpath(path)
    const stat = await fs.stat(real)
    const root = stat.isDirectory() ? real : dirname(real)
    roots.delete(root)
    roots.add(root)
    while (roots.size > MAX_ROOTS) roots.delete(roots.values().next().value)
    await persist()
    return true
  }

  const allows = async (path) => {
    await ready()
    if (typeof path !== 'string' || !path || path.length > MAX_PATH_LENGTH || !isAbsolute(path)) return false
    let target
    try {
      target = await canonicalTarget(path)
    } catch {
      return false
    }
    for (const root of roots) {
      if (isInside(normalize(root), normalize(target))) return true
    }
    return false
  }

  const assertAllowed = async (path, context = null) => {
    if (await allows(path)) return path
    if (requestAccess && typeof path === 'string' && path.length <= MAX_PATH_LENGTH && isAbsolute(path)) {
      let target
      try { target = await canonicalTarget(path) } catch { target = resolve(path) }
      let root = target
      try {
        if (!(await fs.stat(target)).isDirectory()) root = dirname(target)
      } catch { root = dirname(target) }
      const key = normalize(root)
      if ((deniedAccess.get(key) || 0) > Date.now()) throw new Error('Path access was denied.')
      let pending = pendingAccess.get(key)
      if (!pending) {
        pending = promptQueue.catch(() => false).then(() => requestAccess(root, context)).then(async (approved) => {
          if (approved) {
            deniedAccess.delete(key)
            await grant(root)
          } else {
            deniedAccess.set(key, Date.now() + 5000)
            while (deniedAccess.size > 256) deniedAccess.delete(deniedAccess.keys().next().value)
          }
          return approved
        }).finally(() => pendingAccess.delete(key))
        pendingAccess.set(key, pending)
        promptQueue = pending
      }
      await pending
      if (await allows(path)) return path
    }
    throw new Error('Path is outside the folders selected in QText.')
  }

  return { ready, grant, allows, assertAllowed, roots }
}
