import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'

export const TEST_STATE = '.wrangler/test-state'

export default function setup() {
  rmSync(TEST_STATE, { recursive: true, force: true })
  mkdirSync('../frontend/dist', { recursive: true })
  execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', TEST_STATE], {
    stdio: 'pipe',
    env: { ...process.env, CI: '1' },
  })
}
