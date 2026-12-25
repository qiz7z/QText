import { useEffect, useState } from 'react'

const hasExternalFiles = (event) =>
  Array.from(event.dataTransfer?.types || []).includes('Files')

const IMAGE_NAME_RE = /\.(?:avif|bmp|gif|jpe?g|png|svg|webp)$/i
const isImageFile = (file) => {
  if (file?.type?.startsWith('image/') || IMAGE_NAME_RE.test(file?.name || '')) return true
  try {
    return IMAGE_NAME_RE.test(window.api.getPathForDroppedFile?.(file) || '')
  } catch {
    return false
  }
}

// Video/audio dropped into the editor become a `<video>`/`<audio>` embed
// (editor-dom-content.js), like images.
const MEDIA_NAME_RE = /\.(?:mp4|m4v|webm|ogv|mov|mp3|m4a|aac|wav|ogg|oga|flac|opus)$/i
const MEDIA_TYPE_RE = /^(?:image|video|audio)\//
const isEmbeddableFile = (file) => {
  if (isImageFile(file) || MEDIA_TYPE_RE.test(file?.type || '') || MEDIA_NAME_RE.test(file?.name || '')) return true
  try {
    return MEDIA_NAME_RE.test(window.api.getPathForDroppedFile?.(file) || '')
  } catch {
    return false
  }
}

const hasImageDropInsideEditor = (event) => {
  if (!event.target?.closest?.('.ProseMirror')) return false
  const items = [...(event.dataTransfer?.items || [])]
  const files = [...(event.dataTransfer?.files || [])]
  return items.some((item) => item.kind === 'file' && MEDIA_TYPE_RE.test(item.type)) ||
    files.some(isEmbeddableFile)
}

const droppedNativeFiles = (dataTransfer, accept = () => true) =>
  [...(dataTransfer?.files || [])].filter(accept)

// Desktop shell drop-open boundary. External image drops inside ProseMirror
// stay owned by editor-dom-content.js so they are inserted/persisted rather
// than opened as tabs. Internal tab/sidebar/outline drags do not carry the
// native `Files` type and are ignored.
export function useDropOpen({ enabled, openPaths, addFolder }) {
  const [active, setActive] = useState(false)

  useEffect(() => {
    if (!enabled || !window.api.authorizeDroppedFiles || !window.api.getPathForDroppedFile) {
      setActive(false)
      return undefined
    }

    const openDroppedFiles = async (files) => {
      if (!files.length) return
      const entries = await window.api.authorizeDroppedFiles(files)
      const paths = []
      for (const entry of entries || []) {
        if (entry?.type === 'dir') addFolder(entry.path)
        else if (entry?.type === 'file') paths.push(entry.path)
      }
      if (paths.length) await openPaths(paths)
    }

    const onDragOver = (event) => {
      if (!hasExternalFiles(event)) return
      if (hasImageDropInsideEditor(event)) {
        setActive(false)
        return
      }
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
      setActive(true)
    }

    const onDragLeave = (event) => {
      if (!event.relatedTarget) setActive(false)
    }

    const onDrop = (event) => {
      if (!hasExternalFiles(event)) return
      setActive(false)
      if (hasImageDropInsideEditor(event)) {
        // Let the editor insert every image in the payload, while still opening
        // any accompanying documents/folders instead of silently discarding
        // them. Synthetic/clipboard Files have no native path and are ignored.
        const remaining = droppedNativeFiles(event.dataTransfer, (file) => !isEmbeddableFile(file))
        void openDroppedFiles(remaining).catch(() => {})
        return
      }
      event.preventDefault()
      event.stopPropagation()
      const files = droppedNativeFiles(event.dataTransfer)
      void openDroppedFiles(files)
        // The dropped item may disappear or become unreadable after the native
        // drag starts. Treat that like a cancelled drop instead of leaving an
        // unhandled renderer promise rejection.
        .catch(() => {})
    }

    // Capture drop before ProseMirror can consume an unsupported non-image
    // file. The explicit image exception above leaves its existing target-side
    // handler untouched.
    window.addEventListener('dragover', onDragOver, true)
    window.addEventListener('dragleave', onDragLeave, true)
    window.addEventListener('drop', onDrop, true)
    return () => {
      window.removeEventListener('dragover', onDragOver, true)
      window.removeEventListener('dragleave', onDragLeave, true)
      window.removeEventListener('drop', onDrop, true)
    }
  }, [enabled, openPaths, addFolder])

  return active
}
