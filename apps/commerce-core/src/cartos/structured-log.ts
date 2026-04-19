export type LogLevel = 'info' | 'warn' | 'error' | 'debug'

export function cartosLog(level: LogLevel, message: string, fields: Record<string, unknown> = {}): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    svc: 'commerce-core',
    level,
    msg: message,
    ...fields,
  })
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.log(line)
}
