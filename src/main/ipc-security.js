export const isMainFrameIpcEvent = (event) => {
  const sender = event?.sender
  return Boolean(sender && event?.senderFrame && event.senderFrame === sender.mainFrame)
}

export function createTrustedIpcMain(ipcMain, isTrustedSender) {
  const trusted = (event) => isMainFrameIpcEvent(event) && isTrustedSender?.(event) === true
  return {
    handle(channel, listener) {
      return ipcMain.handle(channel, (event, ...args) => {
        if (!trusted(event)) throw new Error('Untrusted renderer.')
        return listener(event, ...args)
      })
    },
    on(channel, listener) {
      return ipcMain.on(channel, (event, ...args) => {
        if (!trusted(event)) return
        return listener(event, ...args)
      })
    }
  }
}
