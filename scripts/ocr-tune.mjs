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

async function prep(buf, tag) {
  const out = join(root, 'fixtures', `prep-${tag}.png`)
  await sharp(buf)
    .rotate()
    .resize({ width: 2800, withoutEnlargement: false })
    .grayscale()
    .normalize()
    .sharpen({ sigma: 1.2 })
    .linear(1.35, -20)
    .threshold(168)
    .png()
    .toFile(out)
  return out
}

async function prepSoft(buf, tag) {
  const out = join(root, 'fixtures', `prep-${tag}.png`)
  await sharp(buf)
    .rotate()
    .resize({ width: 2600, withoutEnlargement: false })
    .grayscale()
    .normalize()
    .modulate({ brightness: 1.05 })
    .sharpen()
    .png()
    .toFile(out)
  return out
}

function score(text) {
  const found = EXPECTED.filter((n) => text.includes(n))
  const ap = (text.match(/[AP休★]/g) || []).length
  return { found, score: found.length * 20 + Math.min(ap, 80), ap }
}

const raw = readFileSync(imgPath)
const variants = [
  { tag: 'soft', path: await prepSoft(raw, 'soft'), psm: '6' },
  { tag: 'hard', path: await prep(raw, 'hard'), psm: '6' },
  { tag: 'soft4', path: await prepSoft(raw, 'soft4'), psm: '4' },
  { tag: 'soft11', path: await prepSoft(raw, 'soft11'), psm: '11' },
]

const worker = await createWorker('chi_tra', 1, {
  langPath,
  gzip: true,
  logger: () => {},
})

let best = { score: -1 }
for (const v of variants) {
  await worker.setParameters({
    tessedit_pageseg_mode: v.psm,
    preserve_interword_spaces: '1',
  })
  const { data } = await worker.recognize(v.path)
  const text = data.text || ''
  const s = score(text)
  console.log(v.tag, 'psm', v.psm, 'names', s.found.length, s.found.join(','), 'ap', s.ap, 'score', s.score)
  writeFileSync(join(root, 'fixtures', `ocr-${v.tag}.txt`), text, 'utf8')
  if (s.score > best.score) best = { ...s, tag: v.tag, text }
}

await worker.terminate()
console.log('BEST', best.tag, best.found.length, best.found.join(','))
writeFileSync(join(root, 'fixtures', 'ocr-best.txt'), best.text || '', 'utf8')
