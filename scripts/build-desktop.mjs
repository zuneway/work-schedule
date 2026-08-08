import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function run(cmd, args, env = {}) {
  const r = spawnSync(cmd, args, {
    cwd: projectRoot,
    stdio: 'inherit',
    env: { ...process.env, ...env },
    shell: true,
  })
  if (r.status !== 0) process.exit(r.status ?? 1)
}

run('node', ['scripts/sync-tesseract.mjs'])
run('node', ['scripts/generate-icons.mjs'])
run('npx', ['tsc', '--noEmit'])
run('npx', ['vite', 'build'], { ELECTRON: '1' })
run('npx', ['electron-builder', '--win', '--publish', 'never'])
