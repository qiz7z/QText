import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { milkdownFixes } from '../vite.milkdown-fixes.mjs'

const modulePath = fileURLToPath(import.meta.resolve('@codemirror/view'))
const source = await readFile(modulePath, 'utf8')
const plugin = milkdownFixes()
const transformed = plugin.transform(source, modulePath).code
const start = transformed.indexOf('const hideNativeSelection =')
const end = transformed.indexOf('const setDropCursorPos =', start)
assert.ok(start >= 0 && end > start)
const block = transformed.slice(start, end)
assert.ok(block.includes('"& .hm-cm-native-focus"'))
assert.equal(block.includes('"& :focus"'), false)
const [theme, FocusScope] = new Function('Prec', 'EditorView', 'ViewPlugin', block + '\nreturn hideNativeSelection')(
  { highest: (value) => value },
  { theme: (value) => value },
  { fromClass: (value) => value }
)
assert.ok(theme['.cm-line']['& ::selection, &::selection'], 'preserve CodeMirror drawn selection rules')
assert.equal(theme['.cm-content']['& .hm-cm-native-focus']['&::selection, & ::selection'].backgroundColor, 'Highlight !important')

const createTarget = () => {
  const classes = new Set()
  return { classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name), contains: (name) => classes.has(name) } }
}
const input = createTarget()
const button = createTarget()
const outside = createTarget()
const listeners = new Map()
const content = createTarget()
Object.assign(content, {
  contains: (node) => node === content || node === input || node === button,
  ownerDocument: { activeElement: outside },
  addEventListener: (type, handler) => listeners.set(type, handler),
  removeEventListener: (type, handler) => { if (listeners.get(type) === handler) listeners.delete(type) }
})
const marked = (node) => node.classList.contains('hm-cm-native-focus')
const scope = new FocusScope({ contentDOM: content })
assert.equal(listeners.size, 2)
listeners.get('focusin')({ target: content })
assert.equal(marked(content), false, 'the main CodeMirror editable is not a native widget')
listeners.get('focusin')({ target: outside })
assert.equal(marked(outside), false)
listeners.get('focusin')({ target: input })
assert.equal(marked(input), true)
listeners.get('focusin')({ target: button })
assert.equal(marked(input), false)
assert.equal(marked(button), true)
listeners.get('focusout')({ target: input })
assert.equal(marked(button), true, 'a stale focusout must not clear a different target')
listeners.get('focusout')({ target: button })
assert.equal(marked(button), false)
listeners.get('focusin')({ target: input })
scope.destroy()
assert.equal(marked(input), false)
assert.equal(listeners.size, 0, 'destroy detaches listeners and clears the focus marker')
content.ownerDocument.activeElement = button
const alreadyFocused = new FocusScope({ contentDOM: content })
assert.equal(marked(button), true, 'initial widget focus is restored when the extension is reconfigured')
alreadyFocused.destroy()
assert.equal(marked(button), false)

assert.throws(() => milkdownFixes().transform(source.replace('const hideNativeSelection =', 'const renamedNativeSelection ='), modulePath), /code to patch.*changed/)
assert.throws(() => milkdownFixes().buildEnd.call({ error: (message) => { throw new Error(message) } }), /no bundled file matched/)
let filter
plugin.config().optimizeDeps.esbuildOptions.plugins[0].setup({ onLoad: (options) => { filter = options.filter } })
assert.ok(filter.test(modulePath), 'the dev pre-bundle must apply the same guarded patch')
console.log('PASS guarded CodeMirror focus scope: selection styles, native focus transitions, reconfigure, cleanup and build/dev drift guards')
