import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.join(root, 'public', 'mascot-calendar.png')
const outDir = path.join(root, 'public', 'icons')

if (!fs.existsSync(src)) {
  console.error('[generate-icons] missing', src)
  process.exit(1)
}

fs.mkdirSync(outDir, { recursive: true })

const sizes = [192, 512]
for (const size of sizes) {
  const out = path.join(outDir, `icon-${size}.png`)
  await sharp(src)
    .resize(size, size, { fit: 'cover' })
    .png()
    .toFile(out)
  console.log('[generate-icons]', path.relative(root, out))
}

// Windows .ico for electron-builder (multi-size png packed as ico via sharp isn't great;
// electron-builder accepts png as icon on win in recent versions — also write 256 png)
await sharp(src).resize(256, 256, { fit: 'cover' }).png().toFile(path.join(outDir, 'icon-256.png'))
console.log('[generate-icons] done')
