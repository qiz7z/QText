import fs from 'node:fs/promises'
import { constants as fsConstants, existsSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { conflictCopyName, conflictSuffixFor } from './sync/conflict-name.js'
import { writeFileAtomic } from './atomic-write.js'
import { networkVolumes } from './network-volume.js'
import { historyStore, recordBeforeSave, recordBeforeTrash, recordManualSave } from './history/history-service.js'

export { writeFileAtomic }

const IGNORED_DIRS = new Set(['.git', 'node_modules', '.DS_Store', '.obsidian', '.qtext', 'out', 'dist'])

// `strict`: a folder that cannot be read throws instead of reading as empty
// (the tree re-reading a folder on a share keeps what it shows while the
// share is away).
export async function readDirectoryTree(dir, { showHidden = false, markdownPattern, strict = false } = {}) {
  let entries
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch (error) {
    if (strict) throw error
    return []
  }

  const nodes = []
  for (const entry of entries) {
    if (entry.name.startsWith('.') && !showHidden && entry.name !== '.gitignore') continue
    if (entry.isDirectory() && IGNORED_DIRS.has(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      nodes.push({ name: entry.name, path: full, type: 'dir', children: null })
    } else if (markdownPattern?.test(entry.name)) {
      nodes.push({ name: entry.name, path: full, type: 'file' })
    }
  }

  nodes.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'dir' ? -1 : 1
    return a.name.localeCompare(b.name)
  })
  return nodes
}

async function collectMarkdownFiles(root, dir, acc, depth, options) {
  if (depth > 12 || acc.length > 5000) return
  let entries
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return
  }

  for (const entry of entries) {
    if (entry.name.startsWith('.') && !options.showHidden) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue
      await collectMarkdownFiles(root, full, acc, depth + 1, options)
    } else if (options.markdownPattern?.test(entry.name)) {
      acc.push({
        name: entry.name,
        path: full,
        rel: full.slice(root.length + 1).replace(/\\/g, '/')
      })
    }
  }
}

export async function listMarkdownFiles(root, options = {}) {
  const acc = []
  await collectMarkdownFiles(root, root, acc, 0, {
    showHidden: false,
    ...options
  })
  return acc
}

export function nextDuplicatePath(path, pathExists = existsSync) {
  const dir = dirname(path)
  const ext = extname(path)
  const stem = basename(path, ext)
  let target = join(dir, `${stem} copy${ext}`)
  let index = 2
  while (pathExists(target)) target = join(dir, `${stem} copy ${index++}${ext}`)
  return target
}

// Classify paths supplied by Electron's native drag-and-drop bridge. Keep the
// filesystem check in the main process: the isolated renderer receives only a
// bounded `{ path, type }` result and never guesses directories from a missing
// MIME type or filename suffix. Missing/special paths are ignored so one bad
// item cannot prevent the remaining dropped files from opening.
export async function classifyFileSystemPaths(paths, { stat = fs.stat } = {}) {
  if (!Array.isArray(paths)) return []
  const seen = new Set()
  const classified = []
  for (const path of paths.slice(0, 200)) {
    if (typeof path !== 'string' || !path || seen.has(path)) continue
    seen.add(path)
    try {
      const entry = await stat(path)
      if (entry.isDirectory()) classified.push({ path, type: 'dir' })
      else if (entry.isFile()) classified.push({ path, type: 'file' })
    } catch {
      // The item may have moved between drag start and drop. Ignore it and keep
      // processing the rest of the payload.
    }
  }
  return classified
}

export function registerFileSystemIpc(ipcMain, { shell, markdownPattern, network = networkVolumes, isPathAllowed = null, assertPathAllowed = null, grantPath = null }) {
  const assertPath = async (path, event) => {
    if (assertPathAllowed) return assertPathAllowed(path, event)
    if (isPathAllowed && !await isPathAllowed(path)) throw new Error('Path is outside the folders selected in QText.')
  }
  let showHidden = false
  // On a network share, look the file up again first: the share's client may
  // still answer with the file another machine just replaced
  // (network-volume.js) — an old text on reload, a missed change before an
  // auto-save.
  const refresh = (path) => network.refresh(path).catch(() => false)

  ipcMain.handle('fs:readFile', async (event, path) => {
    await assertPath(path, event)
    await refresh(path)
    const content = await fs.readFile(path, 'utf8')
    const stat = await fs.stat(path)
    return { content, mtimeMs: stat.mtimeMs }
  })

  // Serialize simultaneous manual/automatic saves to the same path. Each
  // writer rechecks its own snapshot after the preceding writer finishes.
  const writes = new Map()
  ipcMain.handle('fs:writeFile', async (event, path, content, options) => {
    await assertPath(path, event)
    const previous = writes.get(path)
    const operation = (async () => {
      if (previous) await previous.catch(() => {})
      return saveFile(path, content, options)
    })()
    writes.set(path, operation)
    try {
      return await operation
    } finally {
      if (writes.get(path) === operation) writes.delete(path)
    }
  })

  async function saveFile(path, content, options) {
    const expected = options?.expectedContent
    const mtime = options?.expectedMtimeMs
    const guarded = typeof expected === 'string' || typeof mtime === 'number'
    await refresh(path)
    // Sync clients can restore an older timestamp or preserve the original
    // timestamp and file length. Compare the actual text immediately before
    // replacement, including after history recording and Windows retries.
    const verify = async () => {
      try {
        if (typeof expected === 'string') {
          if (await fs.readFile(path, 'utf8') === expected) return
        } else if ((await fs.stat(path)).mtimeMs === mtime) return
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
        if (options?.allowMissing) return
        throw Object.assign(new Error('Document removed'), { conflict: 'missing' })
      }
      throw Object.assign(new Error('Document changed'), { conflict: 'modified' })
    }
    await recordBeforeSave(path, content)
    try {
      await writeFileAtomic(path, content, guarded ? verify : undefined)
    } catch (error) {
      if (error.conflict) return { conflict: error.conflict }
      throw error
    }
    // Cmd/Ctrl+S with auto-save on: the saved content is a version too.
    if (options?.keepVersion) await recordManualSave(path, content)
    const stat = await fs.stat(path)
    return { mtimeMs: stat.mtimeMs }
  }

  // A free "name (冲突副本 <device> <time>).md" next to `path`: the editor
  // saves the user's version there when the file was changed elsewhere in
  // the same place (docs/cloud-sync-review.md R1). Never an existing file.
  ipcMain.handle('fs:conflictCopyPath', async (event, path) => {
    await assertPath(path, event)
    const suffix = conflictSuffixFor()
    for (let n = 1; n < 100; n += 1) {
      const candidate = conflictCopyName(path, n === 1 ? suffix : `${suffix} ${n}`)
      try {
        await fs.access(candidate)
      } catch (error) {
        if (error?.code === 'ENOENT') return candidate
        throw error
      }
    }
    throw new Error('冲突副本太多，请先整理这个文件夹。')
  })

  ipcMain.handle('fs:rename', async (event, oldPath, newPath) => {
    await assertPath(oldPath, event)
    await assertPath(newPath, event)
    if (existsSync(newPath) && newPath.toLowerCase() !== oldPath.toLowerCase()) {
      throw new Error('A file or folder with that name already exists.')
    }
    await fs.rename(oldPath, newPath)
    // The file's (or folder's) history follows it.
    historyStore()?.movePath(oldPath, newPath).catch((error) => console.warn('history: move failed:', error?.message || error))
    return true
  })

  ipcMain.handle('fs:delete', async (event, path) => {
    await assertPath(path, event)
    await recordBeforeTrash(path)
    await shell.trashItem(path)
    return true
  })

  ipcMain.handle('fs:createFile', async (event, path, content = '') => {
    await assertPath(path, event)
    await fs.writeFile(path, content, { flag: 'wx' })
    return true
  })

  ipcMain.handle('fs:createDir', async (event, path) => {
    await assertPath(path, event)
    await fs.mkdir(path, { recursive: true })
    return true
  })

  ipcMain.handle('settings:setShowHidden', (_event, value) => {
    showHidden = Boolean(value)
    return true
  })

  ipcMain.handle('fs:readDir', async (event, dir, options) => {
    await assertPath(dir, event)
    return readDirectoryTree(dir, { showHidden, markdownPattern, strict: options?.strict === true })
  })

  // Which of these folders are on a network share (the tree re-reads those,
  // useSidebarTree.js).
  ipcMain.handle('fs:networkPaths', async (_event, paths) => {
    if (!Array.isArray(paths)) return []
    return Promise.all(paths.slice(0, 500).map(async (path) => {
      if (isPathAllowed && !await isPathAllowed(path)) return false
      return Promise.resolve().then(() => network.isNetworkPath(path)).then(Boolean, () => false)
    }))
  })

  ipcMain.handle('fs:listFiles', async (event, root) => {
    await assertPath(root, event)
    return listMarkdownFiles(root, { showHidden, markdownPattern })
  })

  ipcMain.handle('fs:openFolderTree', async (event, dir) => {
    await assertPath(dir, event)
    return {
      root: { name: basename(dir), path: dir, type: 'dir' },
      children: await readDirectoryTree(dir, { showHidden, markdownPattern })
    }
  })

  ipcMain.handle('fs:classifyPaths', async (_event, paths) => {
    const allowed = []
    for (const path of Array.isArray(paths) ? paths.slice(0, 200) : []) {
      if (!isPathAllowed || await isPathAllowed(path)) allowed.push(path)
    }
    return classifyFileSystemPaths(allowed)
  })

  ipcMain.handle('fs:authorizeDroppedPaths', async (_event, paths) => {
    if (!grantPath || !Array.isArray(paths)) return []
    const authorized = []
    for (const path of paths.slice(0, 200)) {
      try {
        if (await grantPath(path)) authorized.push(path)
      } catch { /* stale drag source */ }
    }
    return classifyFileSystemPaths(authorized)
  })

  ipcMain.handle('fs:duplicate', async (event, path) => {
    await assertPath(path, event)
    const target = nextDuplicatePath(path)
    // Fail rather than overwrite if the target appears after name selection.
    await fs.copyFile(path, target, fsConstants.COPYFILE_EXCL)
    return target
  })
}
