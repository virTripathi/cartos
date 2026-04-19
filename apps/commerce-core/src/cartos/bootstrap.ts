import { getPgPool } from './db/pool'
import { runCartosMigrations } from './db/migrate'
import { startCommerceEventWorker } from './queues/commerceQueue'
import { cartosLog } from './structured-log'

type BootstrapLogger = { info: (msg: string) => void; warn: (msg: string) => void }

export async function bootstrapCartosMarketing(logger: BootstrapLogger): Promise<void> {
  try {
    await runCartosMigrations(getPgPool())
  } catch (e) {
    logger.warn(`[cartos] migrations skipped or failed: ${String(e)}`)
    cartosLog('warn', 'cartos_migrate_failed', { err: String(e) })
  }
  startCommerceEventWorker()
  logger.info('[cartos] marketing bootstrap complete')
}
