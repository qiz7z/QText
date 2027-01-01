// Route a real browser drag through CDP rather than an OS drag loop, so hidden
// Electron tests never need foreground focus. Keep Chromium's actual payload.
import { sleep } from './cdp.mjs'

export async function interceptNativeDrag(app) {
  let data = null
  const receive = (event) => {
    const message = JSON.parse(event.data)
    if (message.method === 'Input.dragIntercepted') data = message.params.data
  }
  app.ws.addEventListener('message', receive)
  await app.send('Input.setInterceptDrags', { enabled: true })
  return {
    async dropAt({ x, y }, { modifiers = 0 } = {}) {
      for (let i = 0; !data && i < 100; i++) await sleep(20)
      if (!data) throw new Error('Chromium did not intercept a native drag')
      for (const type of ['dragEnter', 'dragOver', 'drop']) {
        await app.send('Input.dispatchDragEvent', { type, x, y, data, modifiers })
      }
      return data
    },
    async dispose() {
      app.ws.removeEventListener('message', receive)
      await app.send('Input.setInterceptDrags', { enabled: false })
    }
  }
}
