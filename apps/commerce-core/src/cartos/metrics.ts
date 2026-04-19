type Counters = {
  commerceEventsReceived: number
  commerceEventsProcessed: number
  campaignsCreated: number
  campaignsSkippedDuplicate: number
  deliveriesAttempted: number
  deliveriesSucceeded: number
  deliveriesFailed: number
  deadLettered: number
}

const counters: Counters = {
  commerceEventsReceived: 0,
  commerceEventsProcessed: 0,
  campaignsCreated: 0,
  campaignsSkippedDuplicate: 0,
  deliveriesAttempted: 0,
  deliveriesSucceeded: 0,
  deliveriesFailed: 0,
  deadLettered: 0,
}

export function metricsSnapshot(): Counters {
  return { ...counters }
}

export function bump<K extends keyof Counters>(key: K, by = 1): void {
  counters[key] += by
}
