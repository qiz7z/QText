import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const iconSvgPath = join(root, 'assets/qtext-icon.svg')
const iconSvg = await readFile(iconSvgPath, 'utf8')
const documentIconSvg = await readFile(join(root, 'assets/qtext-markdown-icon.svg'), 'utf8')
const fileIcon = await loadImage(svgData(documentIconSvg))
const markSvg = iconSvg.replace(/^\s*<rect\b[^>]*\/>(?:\r?\n|$)/gm, '')
const icon = await loadImage(svgData(iconSvg))
const mark = await loadImage(svgData(markSvg))

function svgData(svg) {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}

function canvasWithImage(image, size, fill = 1) {
  const canvas = createCanvas(size, size)
  const inset = Math.round(size * (1 - fill) / 2)
  const extent = size - inset * 2
  const context = canvas.getContext('2d')
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, inset, inset, extent, extent)
  return canvas
}

function png(image, size, fill = 1) {
  return canvasWithImage(image, size, fill).toBuffer('image/png')
}

function savePng(relativePath, image, size, fill = 1) {
  return save(relativePath, png(image, size, fill))
}

async function save(relativePath, data) {
  const target = join(root, relativePath)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, data)
}

function makeIco(sizes, source = icon) {
  const images = sizes.map((size) => ({ size, data: png(source, size, 0.92) }))
  return encodeIco(images)
}

function encodeIco(images) {
  const header = Buffer.alloc(6 + images.length * 16)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)

  let offset = header.length
  images.forEach(({ size, data }, index) => {
    const entry = 6 + index * 16
    header.writeUInt8(size === 256 ? 0 : size, entry)
    header.writeUInt8(size === 256 ? 0 : size, entry + 1)
    header.writeUInt8(0, entry + 2)
    header.writeUInt8(0, entry + 3)
    header.writeUInt16LE(1, entry + 4)
    header.writeUInt16LE(32, entry + 6)
    header.writeUInt32LE(data.length, entry + 8)
    header.writeUInt32LE(offset, entry + 12)
    offset += data.length
  })

  return Buffer.concat([header, ...images.map(({ data }) => data)])
}

function makeIcns(sizes, source = icon) {
  const typeForSize = new Map([
    [16, 'icp4'],
    [32, 'icp5'],
    [64, 'icp6'],
    [128, 'ic07'],
    [256, 'ic08'],
    [512, 'ic09'],
    [1024, 'ic10']
  ])
  const chunks = sizes.map((size) => {
    const data = png(source, size)
    const header = Buffer.alloc(8)
    header.write(typeForSize.get(size), 0, 'ascii')
    header.writeUInt32BE(data.length + header.length, 4)
    return Buffer.concat([header, data])
  })
  const fileHeader = Buffer.alloc(8)
  fileHeader.write('icns', 0, 'ascii')
  fileHeader.writeUInt32BE(chunks.reduce((total, chunk) => total + chunk.length, 8), 4)
  return Buffer.concat([fileHeader, ...chunks])
}

async function saveSplash(relativePath, logoRatio) {
  const target = join(root, relativePath)
  const source = await loadImage(target)
  const canvas = createCanvas(source.width, source.height)
  const context = canvas.getContext('2d')
  const oldBackground = createCanvas(1, 1)
  oldBackground.getContext('2d').drawImage(source, 2, 2, 1, 1, 0, 0, 1, 1)
  const [red, green, blue] = oldBackground.getContext('2d').getImageData(0, 0, 1, 1).data
  context.fillStyle = `rgb(${red}, ${green}, ${blue})`
  context.fillRect(0, 0, source.width, source.height)
  const logoSize = Math.round(source.width * logoRatio)
  context.drawImage(icon, (source.width - logoSize) / 2, (source.height - logoSize) / 2, logoSize, logoSize)
  await save(relativePath, canvas.toBuffer('image/png'))
}

// Rasterize each Windows size at its native resolution, including fractional DPI steps.
const iconIcoSizes = [16, 20, 24, 28, 30, 32, 36, 40, 42, 48, 56, 60, 64, 72, 80, 84, 96, 112, 120, 128, 144, 160, 192, 224, 256]
async function windowsIcon(svg) {
  const frames = []
  for (const size of iconIcoSizes) {
    const extent = size - 2 * Math.round(size * 0.04)
    const image = await loadImage(svgData(svg.replace('width="1024" height="1024"',
      'width="' + extent + '" height="' + extent + '"')))
    frames.push({ size, data: png(image, size, extent / size) })
  }
  return encodeIco(frames)
}

await save('build/icon.ico', await windowsIcon(iconSvg))
await save('build/file-icon.ico', await windowsIcon(documentIconSvg))
if (process.argv.includes('--windows-only')) process.exit(0)
const faviconSizes = [16, 32, 48, 64, 128, 256]

// Desktop, Linux package-manager, website, guide, and renderer brand assets.
await save('icon.png', png(icon, 1024))
await save('assets/logo.png', png(icon, 1024))
await save('build/icon.icns', makeIcns([16, 32, 64, 128, 256, 512, 1024]))
await save('build/file-icon.icns', makeIcns([16, 32, 64, 128, 256, 512, 1024], fileIcon))
for (const size of [16, 24, 32, 48, 64, 128, 256, 512]) {
  await savePng(`build/icons/${size}x${size}.png`, icon, size, 0.92)
}
await savePng('build/icons/icon.png', icon, 256, 0.92)
await save('src/renderer/src/assets/logo.png', png(icon, 512))
await save('src/renderer/src/assets/logo-small.png', png(icon, 96))
await savePng('website/assets/icon.png', icon, 128)
await savePng('guide/public/icon.png', icon, 256)
await save('guide/public/favicon.ico', makeIco(faviconSizes))

// Capacitor web/PWA icons.
for (const size of [48, 72, 96, 128, 192, 256, 512]) {
  await save(`icons/icon-${size}.webp`, canvasWithImage(icon, size).toBuffer('image/webp', 92))
}

// iOS home-screen icon.
await savePng('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', icon, 1024)

// Android legacy launcher icons and adaptive foreground/background layers.
const androidDensities = { ldpi: 0.75, mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
for (const [density, factor] of Object.entries(androidDensities)) {
  const legacySize = Math.round(48 * factor)
  const adaptiveSize = Math.round(108 * factor)
  await savePng(`android/app/src/main/res/mipmap-${density}/ic_launcher.png`, icon, legacySize)

  const roundCanvas = createCanvas(legacySize, legacySize)
  const roundContext = roundCanvas.getContext('2d')
  roundContext.beginPath()
  roundContext.arc(legacySize / 2, legacySize / 2, legacySize / 2, 0, Math.PI * 2)
  roundContext.clip()
  roundContext.drawImage(icon, 0, 0, legacySize, legacySize)
  await save(`android/app/src/main/res/mipmap-${density}/ic_launcher_round.png`, roundCanvas.toBuffer('image/png'))
  await savePng(`android/app/src/main/res/mipmap-${density}/ic_launcher_foreground.png`, mark, adaptiveSize)

  const background = createCanvas(adaptiveSize, adaptiveSize)
  const backgroundContext = background.getContext('2d')
  backgroundContext.fillStyle = '#FAF4E7'
  backgroundContext.fillRect(0, 0, adaptiveSize, adaptiveSize)
  await save(`android/app/src/main/res/mipmap-${density}/ic_launcher_background.png`, background.toBuffer('image/png'))
}

const androidForegroundXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp"
    android:viewportWidth="100" android:viewportHeight="100">
    <path android:strokeColor="#203F40" android:strokeWidth="10"
        android:pathData="M47,20 A26,26 0,1 1,47 72 A26,26 0,1 1,47 20" />
    <path android:strokeColor="#65877B" android:strokeWidth="5" android:strokeLineCap="round"
        android:pathData="M37,40H57M37,50H47" />
    <path android:fillColor="#FAF4E7" android:strokeColor="#FAF4E7" android:strokeWidth="6" android:strokeLineJoin="round"
        android:pathData="M50,49L65,54L85,74Q88,77 85,80L81,84Q78,87 75,84L55,64Z" />
    <path android:fillColor="#D26C43" android:pathData="M50,49L65,54L85,74Q88,77 85,80L81,84Q78,87 75,84L55,64Z" />
    <path android:fillColor="#F2BD86" android:pathData="M50,49L65,54L55,64Z" />
    <path android:fillColor="#203F40" android:pathData="M50,49L57,51.33L52.33,56Z" />
</vector>
`
await save('android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml', Buffer.from(androidForegroundXml))

const androidBackgroundXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:fillColor="#FAF4E7" android:pathData="M0,0h108v108h-108z" />
</vector>
`
await save('android/app/src/main/res/drawable/ic_launcher_background.xml', Buffer.from(androidBackgroundXml))
await save('android/app/src/main/res/values/ic_launcher_background.xml', Buffer.from(`<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FAF4E7</color>\n</resources>\n`))

// Keep the existing quiet launch-screen backgrounds and replace only their centered mark.
const androidRes = join(root, 'android/app/src/main/res')
for (const folder of await readdir(androidRes, { withFileTypes: true })) {
  if (!folder.isDirectory() || !folder.name.startsWith('drawable')) continue
  const splashPath = join(androidRes, folder.name, 'splash.png')
  try {
    const relativePath = splashPath.slice(root.length + 1).replaceAll('\\', '/')
    await readFile(splashPath)
    await saveSplash(relativePath, 0.2 / 0.805)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

const iosSplashFolder = 'ios/App/App/Assets.xcassets/Splash.imageset'
for (const file of await readdir(join(root, iosSplashFolder))) {
  if (!file.endsWith('.png')) continue
  const logoRatio = file.startsWith('Default@') ? (204 / 0.805) / 2732 : 253 / 2732
  await saveSplash(`${iosSplashFolder}/${file}`, logoRatio)
}

// The Open Graph card is a designed brand asset, so update its header mark as well.
const ogPath = 'website/assets/og.jpg'
const ogImage = await loadImage(join(root, ogPath))
const ogCanvas = createCanvas(ogImage.width, ogImage.height)
const ogContext = ogCanvas.getContext('2d')
ogContext.drawImage(ogImage, 0, 0)
ogContext.fillStyle = '#F7F6F0'
ogContext.fillRect(73, 59, 54, 52)
const ogIconSize = 46
ogContext.drawImage(icon, 77, 62, ogIconSize, ogIconSize)
await save(ogPath, ogCanvas.toBuffer('image/jpeg', 92))

console.log('Generated QText app and Markdown document icon assets from their SVG sources')
