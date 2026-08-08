import { createWorker } from 'tesseract.js'
import sharp from 'sharp'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const imgPath = process.argv[2] || join(root, 'fixtures', 'schedule.png')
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
const meta = await sharp(raw).metadata()
const w = meta.width
const h = meta.height
console.log('size', w, h)

// 裁切：左側人名欄、中間班表區（略過最左色條）
const nameCol = await sharp(raw)
  .extract({ left: Math.floor(w * 0.02), top: Math.floor(h * 0.18), width: Math.floor(w * 0.14), height: Math.floor(h * 0.72) })
  .resize({ width: 700, kernel: 'lanczos3' })
  .grayscale()
  .normalize()
  .sharpen()
  .png()
  .toBuffer()

const grid = await sharp(raw)
  .extract({ left: Math.floor(w * 0.16), top: Math.floor(h * 0.22), width: Math.floor(w * 0.82), height: Math.floor(h * 0.68) })
  .resize({ width: 2400, kernel: 'lanczos3' })
  .grayscale()
  .normalize()
  .sharpen()
  .png()
  .toBuffer()

writeFileSync(join(root, 'fixtures', 'crop-names.png'), nameCol)
writeFileSync(join(root, 'fixtures', 'crop-grid.png'), grid)

const worker = await createWorker('chi_tra', 1, { langPath, gzip: true, logger: () => {} })

await worker.setParameters({
  tessedit_pageseg_mode: '4', // single column
  preserve_interword_spaces: '1',
})
const nameRes = await worker.recognize(nameCol)
writeFileSync(join(root, 'fixtures', 'ocr-names.txt'), nameRes.data.text, 'utf8')
console.log('--- NAMES ---')
console.log(nameRes.data.text)

await worker.setParameters({
  tessedit_pageseg_mode: '6',
  tessedit_char_whitelist: 'AP休★☆0123456789:.-~～/／ ',
  preserve_interword_spaces: '1',
})
const gridRes = await worker.recognize(grid)
writeFileSync(join(root, 'fixtures', 'ocr-grid.txt'), gridRes.data.text, 'utf8')
console.log('--- GRID (800) ---')
console.log(gridRes.data.text.slice(0, 800))

await worker.terminate()

const nameText = nameRes.data.text
const found = EXPECTED.filter((n) => nameText.includes(n))
console.log('exact names', found.length, found.join(','))

// fuzzy: show OCR name-like tokens
const tokens = [...nameText.matchAll(/[A-G]?[\u4e00-\u9fff]{2,4}/g)].map((m) => m[0])
console.log('tokens', [...new Set(tokens)].join(' | '))
