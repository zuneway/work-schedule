import { copyFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pub = join(root, 'public', 'tesseract')
const langDir = join(pub, 'lang')
const coreDir = join(pub, 'core')

mkdirSync(langDir, { recursive: true })
mkdirSync(coreDir, { recursive: true })

copyFileSync(
  join(root, 'node_modules', 'tesseract.js', 'dist', 'worker.min.js'),
  join(pub, 'worker.min.js'),
)

const coreSrc = join(root, 'node_modules', 'tesseract.js-core')
for (const name of readdirSync(coreSrc)) {
  const from = join(coreSrc, name)
  // skip package meta
  if (name === 'package.json' || name === 'README.md' || name === 'LICENSE' || name === 'index.js') continue
  copyFileSync(from, join(coreDir, name))
}

const chi = join(root, 'node_modules', '@tesseract.js-data', 'chi_tra', '4.0.0', 'chi_tra.traineddata.gz')
const eng = join(root, 'node_modules', '@tesseract.js-data', 'eng', '4.0.0', 'eng.traineddata.gz')
if (!existsSync(chi) || !existsSync(eng)) {
  console.warn('[sync-tesseract] missing lang data packages; run npm install')
  process.exit(0)
}
copyFileSync(chi, join(langDir, 'chi_tra.traineddata.gz'))
copyFileSync(eng, join(langDir, 'eng.traineddata.gz'))
console.log('[sync-tesseract] public/tesseract ready')
