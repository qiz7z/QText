import { quitHeld } from './quit-hold.js'
import { isTabDirty } from './tab-state.js'

// A single modal per renderer. Never let a second close request answer the
// first one, or close a document while its Save As dialog is still open.
let pending = false
export const closeInProgress = () => pending || quitHeld()

function ask(t, tabs, extraDirty, tray, documents, canSave) {
  const dialog = document.createElement('dialog')
  dialog.className = 'hm-close-prompt'
  dialog.setAttribute('aria-labelledby', 'hm-close-title')
  dialog.setAttribute('aria-describedby', 'hm-close-description')
  const title = document.createElement('h2')
  title.id = 'hm-close-title'
  title.textContent = t(tray ? 'close.tray' : 'close.title', { n: tabs.length + extraDirty })
  const list = document.createElement('ul')
  for (const tab of [...tabs, ...documents]) {
    const item = document.createElement('li')
    item.textContent = tab.title
    item.title = tab.path || tab.title
    list.append(item)
  }
  const detail = document.createElement('p')
  detail.id = 'hm-close-description'
  detail.textContent = t(tray ? 'close.trayHint' : extraDirty ? 'close.allWindows' : 'close.warning', { n: extraDirty })
  const actions = document.createElement('div')
  function button(action, key) {
    const b = document.createElement('button')
    b.type = 'button'
    b.dataset.action = action
    b.textContent = t(key)
    b.autofocus = action === 'cancel'
    b.onclick = () => dialog.close(action)
    actions.append(b)
  }
  button('discard', tray ? 'close.hide' : 'close.discard')
  button('cancel', 'common.cancel')
  if (canSave) button('save', tray ? 'close.saveHide' : extraDirty ? 'close.saveAll' : 'close.save')
  dialog.append(title, list, detail, actions)
  dialog.onkeydown = (event) => event.stopPropagation()
  document.querySelector('.app').append(dialog)
  return new Promise((resolve) => {
    dialog.onclose = () => {
      dialog.remove()
      resolve(dialog.returnValue)
    }
    dialog.showModal()
  })
}

export async function confirmUnsaved({ tabsRef, include, saveTab, commitAllLive, t, extraDirty = 0, tray = false, documents = [], saveOthers }) {
  if (pending) return false
  pending = true
  try {
    commitAllLive()
    const dirty = () => tabsRef.current.filter((tab) => include(tab) && isTabDirty(tab))
    const tabs = dirty()
    if (!tabs.length && !extraDirty) return true
    const choice = await ask(t, tabs, extraDirty, tray, documents, !extraDirty || !!saveOthers)
    commitAllLive()
    if (choice === 'discard') return dirty().every(({ id }) => tabs.some((tab) => tab.id === id))
    if (choice !== 'save' || (extraDirty && !saveOthers)) return false
    for (const tab of tabs) {
      const result = await saveTab(tab.id)
      if (!result?.ok) return false
    }
    if (saveOthers && !(await saveOthers())?.ok) return false
    // A write can finish after another edit. Only close a clean document.
    commitAllLive()
    return dirty().length === 0
  } catch (error) {
    console.error('Could not complete close request', error)
    return false
  } finally {
    pending = false
  }
}
