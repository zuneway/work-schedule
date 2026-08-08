import { createWorker } from 'tesseract.js'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const imgPath = process.argv[2] || join(root, 'fixtures', 'schedule.jpg')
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

console.log('image', imgPath)
const worker = await createWorker(['chi_tra', 'eng'], 1, {
  langPath,
  gzip: true,
  logger: (m) => {
    if (m.status === 'recognizing text' && typeof m.progress === 'number') {
      const p = Math.round(m.progress * 100)
      if (p % 20 === 0) console.log('ocr', p + '%')
    }
  },
})

await worker.setParameters({
  tessedit_pageseg_mode: '6',
  preserve_interword_spaces: '1',
})

const buf = readFileSync(imgPath)
const { data } = await worker.recognize(buf)
await worker.terminate()

const text = data.text || ''
writeFileSync(join(root, 'fixtures', 'ocr-raw.txt'), text, 'utf8')
console.log('--- OCR TEXT (first 1500) ---')
console.log(text.slice(0, 1500))
console.log('--- END ---')

const found = []
for (const name of EXPECTED) {
  if (text.includes(name)) found.push(name)
}
const missing = EXPECTED.filter((n) => !found.includes(n))
console.log('expected names found', found.length + '/' + EXPECTED.length, found.join(','))
console.log('missing', missing.join(',') || '(none)')
console.log('chars', text.length)
