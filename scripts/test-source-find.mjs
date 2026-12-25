// Standalone by default; the large-document runner supplies CDP_PORT.
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launchBuiltElectron, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { pressKey, MOD_MODIFIER } from './lib/human-input.mjs'
import { connectCdp, sleep } from './lib/cdp.mjs'

const commonQuery = process.env.FIND_QUERY || '企业'
const testModeSwitch = process.argv.includes('--mode-switch')

async function main({ send, evaluate }) {
  const source = "[...document.querySelectorAll('textarea.source-editor')].find(el => el.offsetParent)"
  const toggle = "[...document.querySelectorAll('.status-btn')].find(b => b.offsetParent && /源码|Source/i.test(b.title))"
  const waitFor = async (expression, label) => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (await evaluate(`Boolean(${expression})`)) return
      await sleep(100)
    }
    throw new Error('Timed out waiting for ' + label)
  }
  if (!process.env.CDP_PORT) {
    await waitFor(`[...document.querySelectorAll('.ProseMirror, textarea.source-editor')].some(el =>
      el.offsetParent && (el.value || el.textContent).includes('独一无二的末尾查询'))`, 'fixture')
  }
  await waitFor(`${source} || ${toggle}`, 'source toggle')
  if (!await evaluate(`Boolean(${source})`)) await evaluate(`${toggle}.click()`)
  await waitFor(`${source}?.value`, 'visible source text')
  await pressKey(send, { key: 'f', code: 'KeyF', modifiers: MOD_MODIFIER })
  await waitFor("document.querySelector('.findbar input')", 'find bar')

  const setQuery = async (query, direction = null) => {
    await evaluate(`(() => {
      const input = document.querySelector('.findbar input')
      if (!input) return false
      input.focus()
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(query)})
      input.dispatchEvent(new Event('input', { bubbles: true }))
      if (${direction !== null}) document.querySelector('.findbar-row').querySelectorAll('button')[${direction === 'prev' ? 0 : 1}].click()
      return true
    })()`)
    // Drain the deferred source refresh even in throttled background windows.
    await evaluate('new Promise(resolve => requestAnimationFrame(() => resolve(true)))')
    await sleep(100)
  }
  const snapshot = () => evaluate(`(() => {
    const textarea = [...document.querySelectorAll('textarea.source-editor')].find((node) => node.offsetParent)
    if (!textarea) return { error: 'No visible source textarea' }
    const textareaRect = textarea.getBoundingClientRect()
    const marks = [...document.querySelectorAll('.hm-source-find-current')].map((node) => {
      const rect = node.getBoundingClientRect()
      return { top: rect.top, bottom: rect.bottom, width: rect.width }
    })
    return {
      count: document.querySelector('.findbar-count')?.textContent || '',
      selection: [textarea.selectionStart, textarea.selectionEnd],
      scrollTop: textarea.scrollTop,
      maxScroll: Math.max(0, textarea.scrollHeight - textarea.clientHeight),
      viewportTop: textareaRect.top,
      viewportBottom: textareaRect.bottom,
      viewportCenter: (textareaRect.top + textareaRect.bottom) / 2,
      marks
    }
  })()`)
  const revealed = (state) => {
    if (!state.marks?.length) return false
    // A single current source match can paint as multiple overlay rects when the
    // selected text wraps across visual lines. Treat those fragments as one
    // revealed range instead of requiring exactly one rectangle.
    const top = Math.min(...state.marks.map((mark) => mark.top))
    const bottom = Math.max(...state.marks.map((mark) => mark.bottom))
    const centered = Math.abs((top + bottom) / 2 - state.viewportCenter) < 36
    const visible = top >= state.viewportTop && bottom <= state.viewportBottom
    const atBoundary = state.scrollTop <= 1 || state.scrollTop >= state.maxScroll - 1
    return centered || (atBoundary && visible)
  }

  const unique = await evaluate(`(() => {
    const textarea = [...document.querySelectorAll('textarea.source-editor')].find((node) => node.offsetParent)
    const value = textarea?.value || ''
    const words = value.slice(Math.floor(value.length * 0.7)).match(/[\\u4e00-\\u9fff]{6,12}/g) || []
    const query = words.find((word) => value.indexOf(word) === value.lastIndexOf(word))
    return query ? { query, offset: value.indexOf(query) } : null
  })()`)
  if (!unique) throw new Error('Could not find a unique late-document query')
  await setQuery(unique.query)
  const uniqueState = await snapshot()
  const uniquePass = uniqueState.selection[0] === unique.offset && revealed(uniqueState)

  await setQuery(commonQuery, 'prev')
  const previous = await snapshot()
  await setQuery(unique.query)
  await setQuery(commonQuery, 'next')
  const immediate = await snapshot()
  await setQuery(unique.query)
  await setQuery(commonQuery)
  const initial = await snapshot()
  const total = Number(initial.count.split('/')[1] || 0)
  if (total < 2) throw new Error(`Query ${JSON.stringify(commonQuery)} needs at least two matches`)
  const steps = []
  for (let i = 0; i < Math.min(10, total - 1); i++) {
    await evaluate(`document.querySelectorAll('.findbar-row')[0].querySelectorAll('button')[1].click()`)
    await sleep(150)
    steps.push(await snapshot())
  }
  const stepsPass = steps.every((state, index) =>
    state.count.startsWith(`${index + 2}/`) && state.selection[0] >= 0 && revealed(state)
  )
  let modeSwitch = null
  if (testModeSwitch) {
    const countBefore = steps.at(-1)?.count || initial.count
    const toggleMode = async () => {
      await evaluate(`${toggle}.click()`)
      await sleep(850)
    }
    const modeSnapshot = () => evaluate(`(() => {
      const textarea = [...document.querySelectorAll('textarea.source-editor')].find(el => el.offsetParent)
      return {
        mode: textarea ? 'source' : 'rich',
        count: document.querySelector('.findbar-count')?.textContent || '',
        selection: textarea ? [textarea.selectionStart, textarea.selectionEnd] : null,
        sourceMarks: document.querySelectorAll('.hm-source-find-current').length,
        richMatches: CSS.highlights?.get('hm-find')?.size || 0,
        richCurrent: CSS.highlights?.get('hm-find-current')?.size || 0
      }
    })()`)
    await toggleMode()
    const rich = await modeSnapshot()
    await toggleMode()
    const source = await modeSnapshot()
    modeSwitch = {
      passed: rich.mode === 'rich' && rich.count === countBefore && rich.richMatches === total && rich.richCurrent === 1 &&
        source.mode === 'source' && source.count === countBefore && source.sourceMarks === 1 &&
        source.selection?.[0] !== source.selection?.[1],
      rich,
      source
    }
  }
  const fastPass = previous.count === total + '/' + total && revealed(previous) &&
    immediate.count === '2/' + total && revealed(immediate) &&
    immediate.selection[0] === steps[0].selection[0]
  const passed = fastPass && initial.count === '1/' + total && uniquePass && stepsPass && (!modeSwitch || modeSwitch.passed)
  console.log(JSON.stringify({ passed, previous, immediate, initial, unique: { ...unique, state: uniqueState }, commonQuery, total, steps, modeSwitch }, null, 2))
  if (!passed) process.exitCode = 2
}

let app, root
try {
  if (process.env.CDP_PORT) {
    app = await connectCdp()
  } else {
    root = await mkdtemp(join(tmpdir(), 'qtext-source-find-'))
    const file = join(root, 'find.md')
    await writeFile(file, (commonQuery + '信息与测试。\n\n').repeat(180) + '这里是独一无二的末尾查询文本。\n')
    app = await launchBuiltElectron({ port: 19824, profileDir: join(root, 'profile'), appArgs: [file] })
  }
  await main(app)
} finally {
  if (app?.launched) await stopBuiltElectron(app, { removeProfile: true })
  else app?.ws.close()
  if (root) await rm(root, { recursive: true, force: true })
}
