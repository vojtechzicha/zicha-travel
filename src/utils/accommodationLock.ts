import type { Payload, PayloadRequest } from 'payload'
import { sql } from '@payloadcms/db-postgres/drizzle'

// One lock per chata around "read the poll's places, check for a duplicate
// and the 30-place cap, create the new one" ("Navrhnout ubytování"). Two
// different people suggesting at once take different per-account vote
// locks, so without this both could read the same list and add the same
// place twice, or push the poll past its cap. Lock order everywhere: the
// vote lock (if any) first, then this one.

type DbSession = { execute?: (q: unknown) => Promise<unknown> } | undefined

/** The drizzle session of a Payload transaction, for raw locking SQL. */
export function transactionSession(payload: Payload, tid: number | string): DbSession {
  return (
    payload.db as unknown as {
      sessions?: Record<string, { db?: DbSession }>
    }
  ).sessions?.[String(tid)]?.db
}

/** Take the chata's places lock inside an open transaction. */
export async function lockChataAccommodations(
  payload: Payload,
  tid: number | string,
  chataId: number,
): Promise<void> {
  const session = transactionSession(payload, tid)
  if (session?.execute) {
    await session.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`accommodations:${chataId}`}))`)
  }
}

/** Run `fn` in its own transaction holding the chata's places lock. */
export async function withAccommodationLock<T>(
  payload: Payload,
  chataId: number,
  fn: (req: PayloadRequest) => Promise<T>,
): Promise<T> {
  const tid = await payload.db.beginTransaction()
  if (tid == null) throw new Error('Transactions unavailable')
  const req = { transactionID: tid } as unknown as PayloadRequest
  try {
    await lockChataAccommodations(payload, tid, chataId)
    const result = await fn(req)
    await payload.db.commitTransaction(tid)
    return result
  } catch (err) {
    await payload.db.rollbackTransaction(tid).catch(() => undefined)
    throw err
  }
}
