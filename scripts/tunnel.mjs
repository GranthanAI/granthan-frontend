// `npm run tunnel`: opens a public ngrok URL for the dev server on port 3000 (start `npm run dev:tunnel` first).
// ngrok lives in ../tools/ngrok (outside this repo, with the authtoken in its own ngrok.yml).
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'tools', 'ngrok')
const exe = join(dir, 'ngrok.exe')
if (!existsSync(exe)) {
  console.error(`ngrok not found at ${exe}`)
  process.exit(1)
}
const child = spawn(exe, ['http', '127.0.0.1:3000', '--config', join(dir, 'ngrok.yml'), ...process.argv.slice(2)], { stdio: 'inherit' })
child.on('exit', (code) => process.exit(code ?? 0))
