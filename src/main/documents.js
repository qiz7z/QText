import { dirname } from 'node:path'
import { BrowserWindow, dialog } from 'electron'
import { createPdfExportService } from './pdf-export.js'
import { createPandocExportService } from './pandoc-export.js'
import { createHtmlExportService } from './html-export.js'

export function registerDocumentIpc(ipcMain, { getMainWindow, getUserDataPath, getThemesDir, markdownExtensions, isTrustedSender, grantPath, assertPathAllowed }) {
  // Dialogs belong to the window that asked (main or a secondary window).
  const getParentWindow = (event) => {
    const sender = event?.sender
    const win = sender && !sender.isDestroyed?.() ? BrowserWindow.fromWebContents(sender) : null
    return win && !win.isDestroyed() ? win : getMainWindow()
  }
  const pdfExport = createPdfExportService({ getMainWindow, getParentWindow })
  const htmlExport = createHtmlExportService({ getMainWindow, getParentWindow, getThemesDir })
  const pandocExport = createPandocExportService({ getMainWindow, getParentWindow, getUserDataPath })
  const trusted = (event) => !isTrustedSender || isTrustedSender(event)
  ipcMain.handle('dialog:openFiles', async (event) => {
    const res = await dialog.showOpenDialog(getParentWindow(event), {
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Markdown', extensions: markdownExtensions },
        { name: 'All Files', extensions: ['*'] }
      ]
    })
    if (res.canceled) return []
    await Promise.all(res.filePaths.map((path) => grantPath?.(path)))
    return res.filePaths
  })

  ipcMain.handle('dialog:openAttachments', async () => {
    const res = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      title: 'Attach Files'
    })
    if (res.canceled) return []
    await Promise.all(res.filePaths.map((path) => grantPath?.(path)))
    return res.filePaths
  })

  ipcMain.handle('dialog:openFolder', async (event) => {
    const res = await dialog.showOpenDialog(getParentWindow(event), { properties: ['openDirectory'] })
    if (res.canceled || !res.filePaths[0]) return null
    await grantPath?.(res.filePaths[0])
    return res.filePaths[0]
  })

  ipcMain.handle('dialog:saveAs', async (event, defaultName) => {
    const res = await dialog.showSaveDialog(getParentWindow(event), {
      defaultPath: defaultName || 'Untitled.md',
      filters: [{ name: 'Markdown', extensions: ['md', 'markdown'] }]
    })
    if (res.canceled || !res.filePath) return null
    // The chosen file need not exist yet. Authorize its existing parent,
    // selected by this native dialog, without broadening any other IPC path.
    await grantPath?.(dirname(res.filePath))
    return res.filePath
  })

  ipcMain.handle('pdf:preview', async (event, payload) => {
    if (!trusted(event)) return { ok: false, error: 'Untrusted renderer.' }
    if (payload?.sourcePath) await assertPathAllowed?.(payload.sourcePath, event)
    return pdfExport.createPreview(event, payload)
  })
  ipcMain.handle('pdf:savePreview', (event, payload) => trusted(event)
    ? pdfExport.savePreview(event, payload)
    : { ok: false, error: 'Untrusted renderer.' })
  ipcMain.handle('pdf:disposePreview', (event, token) => trusted(event)
    ? pdfExport.disposePreview(event, token)
    : false)
  ipcMain.handle('html:preview', async (event, payload) => {
    if (!trusted(event)) return { ok: false, error: 'Untrusted renderer.' }
    if (payload?.sourcePath) await assertPathAllowed?.(payload.sourcePath, event)
    return htmlExport.createPreview(event, payload)
  })
  ipcMain.handle('html:savePreview', (event, payload) => trusted(event)
    ? htmlExport.savePreview(event, payload)
    : { ok: false, error: 'Untrusted renderer.' })
  ipcMain.handle('html:disposePreview', (event, token) => trusted(event)
    ? htmlExport.disposePreview(event, token)
    : false)
  ipcMain.handle('pandoc:detect', (event) => trusted(event)
    ? pandocExport.detect()
    : { available: false, path: null, version: null, error: 'Untrusted renderer.' })
  ipcMain.handle('pandoc:selectExecutable', (event) => trusted(event)
    ? pandocExport.chooseExecutable(event)
    : { ok: false, error: 'Untrusted renderer.' })
  ipcMain.handle('pandoc:export', async (event, payload) => {
    if (!trusted(event)) return { ok: false, error: 'Untrusted renderer.' }
    if (payload?.sourcePath) await assertPathAllowed?.(payload.sourcePath, event)
    return pandocExport.exportDocument(payload, event)
  })
  ipcMain.handle('pandoc:openResult', (event, kind) => trusted(event)
    ? pandocExport.openResult(kind === 'folder' ? 'folder' : 'file', event)
    : { ok: false, error: 'Untrusted renderer.' })
}
