/**
 * Poll TCP until Postgres accepts connections (or timeout).
 * Use before `medusa db:migrate` when Postgres is still starting.
 *
 * Env:
 *   SKIP_DB_WAIT=1          — exit 0 immediately (CI / advanced users)
 *   PGWAIT_HOST             — default 127.0.0.1
 *   PGWAIT_PORT             — default 5432
 *   PGWAIT_TIMEOUT_MS       — default 120000
 *   PGWAIT_INTERVAL_MS      — default 1000
 */
import net from 'node:net'

if (process.env.SKIP_DB_WAIT === '1' || process.env.SKIP_DB_WAIT === 'true') {
  console.log('[db:wait] SKIP_DB_WAIT set — skipping Postgres wait.')
  process.exit(0)
}

const host = process.env.PGWAIT_HOST ?? '127.0.0.1'
const port = Number(process.env.PGWAIT_PORT ?? 5432)
const timeoutMs = Number(process.env.PGWAIT_TIMEOUT_MS ?? 120_000)
const intervalMs = Number(process.env.PGWAIT_INTERVAL_MS ?? 1000)

function tryConnect() {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port }, () => {
      socket.end()
      resolve()
    })
    socket.on('error', reject)
  })
}

const started = Date.now()
console.log(`[db:wait] Waiting for Postgres at ${host}:${port} (timeout ${timeoutMs}ms)...`)

for (;;) {
  try {
    await tryConnect()
    console.log(`[db:wait] Postgres is reachable (${Date.now() - started}ms).`)
    process.exit(0)
  } catch {
    if (Date.now() - started > timeoutMs) {
      console.error(
        `[db:wait] Timed out after ${timeoutMs}ms. Is Postgres running on ${host}:${port}? ` +
          `Set PGWAIT_HOST/PGWAIT_PORT or SKIP_DB_WAIT=1 to skip.`,
      )
      process.exit(1)
    }
    await new Promise((r) => setTimeout(r, intervalMs))
  }
}
