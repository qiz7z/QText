// React wraps KeyboardEvent without copying isComposing. Keep both native
// composition and the legacy IME keyCode path out of application shortcuts.
export function isImeKeyEvent(event) {
  const native = event.nativeEvent || event
  return Boolean(native.isComposing || event.isComposing || native.keyCode === 229 || event.keyCode === 229)
}
