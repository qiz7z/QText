let hold = null
export const quitHeld = () => !!hold

export function releaseQuitHold(token) {
  if (!hold || (token && token !== hold.token)) return
  hold.dialog.close()
  hold.dialog.remove()
  hold = null
}

export function holdForQuit(token, t) {
  if (hold) return hold.token === token
  const dialog = document.createElement('dialog')
  dialog.className = 'hm-close-prompt hm-quit-wait'
  dialog.setAttribute('aria-label', t('close.wait'))
  const title = document.createElement('h2')
  title.textContent = t('close.wait')
  const detail = document.createElement('p')
  detail.textContent = t('close.waitHint')
  detail.setAttribute('role', 'status')
  const actions = document.createElement('div')
  const cancel = document.createElement('button')
  cancel.textContent = t('common.cancel')
  cancel.type = 'button'
  cancel.onclick = () => window.api.cancelAppClose?.()
  actions.append(cancel)
  dialog.append(title, detail, actions)
  dialog.onkeydown = (e) => e.stopPropagation()
  dialog.oncancel = (e) => { e.preventDefault(); window.api.cancelAppClose?.() }
  document.querySelector('.app').append(dialog)
  hold = { token, dialog }
  dialog.showModal()
  return true
}
