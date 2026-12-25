import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const dir = process.argv[2]
const exe = dir && await readFile(`${dir}/QText.exe`)
for (const name of ['icon', 'file-icon']) {
  const ico = await readFile(`build/${name}.ico`)
  if (dir && name === 'file-icon') assert.deepEqual(await readFile(`${dir}/resources/qtext-markdown.ico`), ico)
  assert.equal(ico.readUInt32LE(0), 65536)
  const sizes = new Set()
  const end = 6 + ico.readUInt16LE(4) * 16
  let offset = end
  for (let i = 6; i < end; i += 16) {
    const size = ico[i] || 256
    assert.equal(ico[i], ico[i + 1])
    assert.equal(ico.readUInt32LE(i + 12), offset)
    const frame = ico.subarray(offset, offset += ico.readUInt32LE(i + 8))
    if (exe && name === 'icon') assert.ok(exe.includes(frame), `Missing ${size}px`)
    const image = await loadImage(frame)
    assert.deepEqual([image.width, image.height], [size, size])
    const ctx = createCanvas(size, size).getContext('2d')
    ctx.drawImage(image, 0, 0)
    const alpha = ctx.getImageData(0, 0, size, size).data.filter((_, n) => n % 4 === 3)
    assert.ok(alpha.includes(0) && alpha.includes(255))
    sizes.add(size)
  }
  assert.equal(offset, ico.length)
  for (const size of [16, 20, 24, 28, 32, 40, 48, 60, 64, 72, 96, 128, 192, 256]) assert.ok(sizes.has(size))
  console.log(name, sizes.size, 'sizes OK')
}
