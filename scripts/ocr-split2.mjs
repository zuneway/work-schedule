import { createWorker } from 'tesseract.js'
import sharp from 'sharp'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const imgPath = join(root, 'fixtures', 'schedule.jpg')
const langPath = join(root, 'public', 'tesseract', 'lang')
const EXPECTED = [
  '陳呈榜',
  '曾瓊櫻',
  '王耀賢',
  '陳韻如',
  '謝詠登',
  '陳宏洲',
  '陳冠涵',
  '李峻暐',
  '吳攸語',
  '李冠德',
  '劉立恩',
  '劉修宏',
  '陳柏維',
  '蕭渝護',
]

const raw = readFileSync(imgPath)
const { width: w, height: h } = await sharp(raw).metadata()

// 依原圖比例試多組人名欄裁切
const crops = [
  { tag: 'a', left: 0.0, top: 0.2, width: 0.12, height: 0.7 },
  { tag: 'b', left: 0.0, top: 0.25, width: 0.1, height: 0.65 },
  { tag: 'c', left: 0.01, top: 0.28, width: 0.09, height: 0.6 },
  { tag: 'd', left: 0.0, top: 0.3, width: 0.11, height: 0.55 },
]

const worker = await createWorker('chi_tra', 1, { langPath, gzip: true, logger: () => {} })
await worker.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' })

for (const c of crops) {
  const left = Math.floor(w * c.left)
  const top = Math.floor(h * c.top)
  const width = Math.floor(w * c.width)
  const height = Math.floor(h * c.height)
  const buf = await sharp(raw)
    .extract({ left, top, width, height })
    .resize({ width: 900 })
    .grayscale()
    .normalize()
    .sharpen()
    .linear(1.4, -30)
    .png()
    .toBuffer()
  writeFileSync(join(root, 'fixtures', `crop-name-${c.tag}.png`), buf)
  const { data } = await worker.recognize(buf)
  const text = data.text || ''
  writeFileSync(join(root, 'fixtures', `ocr-name-${c.tag}.txt`), text, 'utf8')
  const found = EXPECTED.filter((n) => text.includes(n))
  const tokens = [...new Set([...text.matchAll(/[A-G]?[\u4e00-\u9fff]{2,4}/g)].map((m) => m[0]))]
  console.log('crop', c.tag, 'exact', found.length, found.join(','), '| tokens', tokens.join(' / '))
}

await worker.terminate()
