import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { createServer } from 'vite'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'public', 'export-preview')
const outPng = path.join(outDir, '2026-08-班表-flat.png')

const server = await createServer({
  root,
  server: { middlewareMode: true },
  appType: 'custom',
})

try {
  const { buildFlatScheduleSvg } = await server.ssrLoadModule('/src/lib/exportFlatSchedule.ts')
  const { august2026FromImage } = await server.ssrLoadModule('/src/data/august2026FromImage.ts')
  const svg = buildFlatScheduleSvg(august2026FromImage)
  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(path.join(outDir, '2026-08-班表-flat.svg'), svg, 'utf8')
  await sharp(Buffer.from(svg)).png().toFile(outPng)
  console.log('wrote', outPng)
} finally {
  await server.close()
}
