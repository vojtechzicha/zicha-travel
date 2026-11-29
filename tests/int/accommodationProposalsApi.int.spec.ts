import { getPayload, Payload, type PayloadRequest } from 'payload'
import config from '@/payload.config'

import { describe, it, beforeAll, afterAll, expect } from 'vitest'
import type { Chata, Participant, TripAccommodationOption, User } from '@/payload-types'
import {
  deleteProposalEndpoint,
  proposeAccommodationEndpoint,
  updateProposalEndpoint,
} from '@/utils/accommodationProposals'
import { exportParticipantBundle } from '@/utils/participantRights'
import {
  confirmPendingVotesForUser,
  discardPendingVote,
  recordVote,
  upsertPendingVote,
} from '@/utils/pendingVotes'

// "Navrhnout ubytování" against the real local API: who may suggest, edit
// and delete places in a planning poll, and that only the whitelisted
// fields ever come from the request. Needs the local docker-compose
// database (pnpm db), like the other *Api specs.

let payload: Payload

const SLUG = 'vitest-proposals'
let chata: Chata
let adminPlace: TripAccommodationOption
let dateOptionId: number
const users: Record<string, User> = {}
const people: Record<string, Participant> = {}

const req = (user: User | null, body: unknown, id?: number) =>
  ({
    payload,
    user: user ? { ...user, collection: 'users' } : null,
    json: async () => body,
    routeParams: id != null ? { id: String(id) } : {},
  }) as unknown as PayloadRequest

const propose = async (user: User | null, body: Record<string, unknown>) => {
  const res = await proposeAccommodationEndpoint.handler(req(user, { chataId: chata.id, ...body }))
  return { status: res.status, data: (await res.json()) as { id?: number; error?: string } }
}
const update = async (user: User | null, id: number, body: Record<string, unknown>) => {
  const res = await updateProposalEndpoint.handler(req(user, body, id))
  return { status: res.status, data: (await res.json()) as { error?: string } }
}
const remove = async (user: User | null, id: number) =>
  (await deleteProposalEndpoint.handler(req(user, {}, id))).status

async function removeFixture() {
  const existing = await payload.find({
    collection: 'chatas',
    where: { slug: { equals: SLUG } },
    limit: 1,
    depth: 0,
    context: { triggerAfterRead: false },
  })
  const found = existing.docs[0]
  if (found) {
    for (const collection of [
      'pending-votes',
      'trip-votes',
      'trip-accommodation-options',
      'trip-date-options',
      'participants',
    ] as const) {
      await payload.delete({ collection, where: { chata: { equals: found.id } }, depth: 0 })
    }
    await payload.delete({ collection: 'chatas', id: found.id, depth: 0 })
  }
  await payload.delete({
    collection: 'users',
    where: { email: { like: 'vitest-proposals-%' } },
    depth: 0,
  })
}

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  await removeFixture()

  const mkUser = async (key: string, role: User['role'], extra: Partial<User> = {}) =>
    (users[key] = await payload.create({
      collection: 'users',
      depth: 0,
      data: {
        email: `vitest-proposals-${key}@example.com`,
        role,
        password: `vitest-${key}-not-used`,
        ...extra,
      } as User,
    }))
  await mkUser('katka', 'user')
  await mkUser('tomas', 'user')
  await mkUser('outsider', 'user')
  await mkUser('newcomer', 'user')
  await mkUser('stranger', 'user')
  await mkUser('existing', 'user')

  chata = await payload.create({
    collection: 'chatas',
    depth: 0,
    context: { triggerAfterRead: false },
    data: { name: 'Vitest návrhy', shortName: 'Návrhy', location: 'Test', slug: SLUG, planningEnabled: true },
  })
  await mkUser('admin', 'admin', { assignedChatas: [chata.id] })
  for (const key of ['katka', 'tomas'] as const) {
    people[key] = await payload.create({
      collection: 'participants',
      depth: 0,
      data: { name: `Vitest ${key}`, chata: chata.id, account: users[key].id },
    })
  }
  dateOptionId = (
    await payload.create({
      collection: 'trip-date-options',
      depth: 0,
      data: { chata: chata.id, label: 'Červenec', dateFrom: '2027-07-03', dateTo: '2027-07-13' },
    })
  ).id
  adminPlace = await payload.create({
    collection: 'trip-accommodation-options',
    depth: 0,
    data: { chata: chata.id, name: 'Od správce', url: 'https://example.com/spravce' },
  })
}, 60_000)

afterAll(async () => {
  await removeFixture()
})

describe('propose', () => {
  let katkaPlace: number

  it('lets a participant suggest a place, stamped with their participant', async () => {
    const res = await propose(users.katka, {
      name: 'Chata u lesa',
      url: 'booking.com/hotel/pl/chata-u-lesa.html',
      description: 'Sauna.',
      // never taken from the body:
      chata: 99999,
      proposedBy: people.tomas.id,
      image: 1,
    })
    expect(res.status).toBe(200)
    katkaPlace = res.data.id!
    const doc = await payload.findByID({ collection: 'trip-accommodation-options', id: katkaPlace, depth: 0 })
    expect(doc).toMatchObject({
      name: 'Chata u lesa',
      url: 'https://booking.com/hotel/pl/chata-u-lesa.html',
      description: 'Sauna.',
      chata: chata.id,
      proposedBy: people.katka.id,
    })
    expect(doc.image ?? null).toBeNull()
  })

  it('refuses anonymous visitors and accounts with nobody in the chata', async () => {
    expect((await propose(null, { name: 'X' })).status).toBe(401)
    expect((await propose(users.outsider, { name: 'X' })).status).toBe(403)
  })

  it('refuses a script link and points a duplicate at the original', async () => {
    expect(await propose(users.tomas, { name: 'X', url: 'javascript:alert(1)' })).toEqual({
      status: 400,
      data: { error: 'invalid-url' },
    })
    const dup = await propose(users.tomas, { name: 'chata u LESA' })
    expect(dup.status).toBe(409)
    expect(dup.data).toMatchObject({ error: 'duplicate', id: katkaPlace })
  })

  it('lets a chata admin without a participant suggest too', async () => {
    const res = await propose(users.admin, { name: 'Tip správce' })
    expect(res.status).toBe(200)
    const doc = await payload.findByID({ collection: 'trip-accommodation-options', id: res.data.id!, depth: 0 })
    expect(doc.proposedBy ?? null).toBeNull()
  })

  it('edit and delete: the proposer and chata admins only', async () => {
    expect((await update(users.tomas, katkaPlace, { name: 'Ukradeno' })).status).toBe(403)
    expect((await update(users.katka, adminPlace.id, { name: 'Moje' })).status).toBe(403)
    expect((await update(users.katka, katkaPlace, { name: 'Chata u lesa II', locationNote: 'Grzybowo' })).status).toBe(200)
    expect((await update(users.admin, katkaPlace, { name: 'Chata u lesa III' })).status).toBe(200)
    const doc = await payload.findByID({ collection: 'trip-accommodation-options', id: katkaPlace, depth: 0 })
    expect(doc).toMatchObject({ name: 'Chata u lesa III', proposedBy: people.katka.id })

    expect(await remove(users.tomas, katkaPlace)).toBe(403)
    expect(await remove(users.katka, adminPlace.id)).toBe(403)
    expect(await remove(users.katka, katkaPlace)).toBe(200)
    expect(await remove(users.katka, katkaPlace)).toBe(404)
  })

  it('two people suggesting the same place at once get one option', async () => {
    const results = await Promise.all([
      propose(users.katka, { name: 'Souběžný tip' }),
      propose(users.tomas, { name: 'souběžný TIP' }),
    ])
    expect(results.map((r) => r.status).sort()).toEqual([200, 409])
    const rows = await payload.find({
      collection: 'trip-accommodation-options',
      where: { and: [{ chata: { equals: chata.id } }, { name: { like: 'ouběžný' } }] },
      depth: 0,
    })
    expect(rows.totalDocs).toBe(1)
  })

  it('takes nothing once the trip is booked (planning off)', async () => {
    await payload.update({
      collection: 'chatas',
      id: chata.id,
      depth: 0,
      context: { triggerAfterRead: false },
      data: { planningEnabled: false },
    })
    try {
      expect((await propose(users.tomas, { name: 'Pozdě' })).data).toEqual({ error: 'planning-closed' })
    } finally {
      await payload.update({
        collection: 'chatas',
        id: chata.id,
        depth: 0,
        context: { triggerAfterRead: false },
        data: { planningEnabled: true },
      })
    }
  })

  it("a person's data export carries their vote and the places they suggested", async () => {
    const res = await propose(users.tomas, { name: 'Tomášův tip', url: 'https://example.com/tip' })
    expect(res.status).toBe(200)
    await payload.create({
      collection: 'trip-votes',
      depth: 0,
      data: { participant: people.tomas.id, accommodations: [res.data.id!, adminPlace.id] },
    })
    const bundle = await exportParticipantBundle(payload, people.tomas.id)
    expect(bundle.proposedAccommodations).toEqual([
      expect.objectContaining({ id: res.data.id, name: 'Tomášův tip', url: 'https://example.com/tip' }),
    ])
    expect(bundle.planningVotes).toHaveLength(1)
    expect(bundle.planningVotes[0].accommodations).toEqual(
      expect.arrayContaining([
        { id: res.data.id, name: 'Tomášův tip' },
        { id: adminPlace.id, name: 'Od správce' },
      ]),
    )
    expect(Array.isArray(bundle.pendingVotes)).toBe(true)
    // nothing of Katka's
    const katka = await exportParticipantBundle(payload, people.katka.id)
    expect(katka.planningVotes).toEqual([])
    expect(katka.proposedAccommodations.map((p) => p.name)).not.toContain('Tomášův tip')
  })
})

describe('a suggestion that rides on a vote (people not in the trip yet)', () => {
  const places = async (name: string) =>
    (
      await payload.find({
        collection: 'trip-accommodation-options',
        where: { and: [{ chata: { equals: chata.id } }, { name: { equals: name } }] },
        depth: 0,
      })
    ).docs
  const proposal = (name: string) => ({
    name,
    url: null,
    locationNote: 'Grzybowo',
    description: null,
    dateOptionIds: [] as number[],
  })

  it('a signed-in newcomer votes and suggests at once: one option, theirs, in their vote', async () => {
    const result = await recordVote(payload, {
      chataId: chata.id,
      user: users.newcomer,
      name: 'Vitest newcomer',
      dateOptionIds: [dateOptionId],
      accommodationOptionIds: [],
      proposal: proposal('Nováčkův tip'),
    })
    expect(result.ok && result.proposalCreated).toBe(true)
    const [option] = await places('Nováčkův tip')
    expect(option.proposedBy).toBe(result.ok ? result.participantId : null)
    expect(result.ok && result.accommodationOptionIds).toContain(option.id)
    // the same vote again (a second confirmation path) adds nothing
    const again = await recordVote(payload, {
      chataId: chata.id,
      user: users.newcomer,
      dateOptionIds: [dateOptionId],
      accommodationOptionIds: [],
      proposal: proposal('nováčkův TIP'),
    })
    expect(again.ok && again.proposalCreated).toBe(false)
    expect(again.ok && again.accommodationOptionIds).toContain(option.id)
    expect(await places('Nováčkův tip')).toHaveLength(1)
  })

  it('a pending vote with a suggestion creates the option only when confirmed, once', async () => {
    const row = await upsertPendingVote(payload, {
      chataId: chata.id,
      userId: users.stranger.id,
      name: 'Vitest stranger',
      dateOptionIds: [dateOptionId],
      accommodationOptionIds: [],
      proposal: proposal('Cizí tip'),
      source: 'email',
      autoConfirm: true,
    })
    expect(row.proposal?.name).toBe('Cizí tip')
    expect(await places('Cizí tip')).toHaveLength(0)
    // in the export of the account, before confirmation
    const first = await confirmPendingVotesForUser(payload, users.stranger.id, { chataId: chata.id })
    expect(first.confirmed).toBe(1)
    const second = await confirmPendingVotesForUser(payload, users.stranger.id, { chataId: chata.id })
    expect(second.confirmed).toBe(0)
    expect(await places('Cizí tip')).toHaveLength(1)
  })

  it('an untrusted row creates nothing on an ordinary sign-in; a discard leaves nothing', async () => {
    const row = await upsertPendingVote(payload, {
      chataId: chata.id,
      userId: users.existing.id,
      name: 'Vitest existing',
      dateOptionIds: [dateOptionId],
      accommodationOptionIds: [],
      proposal: proposal('Podvržený tip'),
      source: 'email',
      autoConfirm: false,
    })
    await confirmPendingVotesForUser(payload, users.existing.id)
    expect(await places('Podvržený tip')).toHaveLength(0)
    expect(await discardPendingVote(payload, users.existing.id, row.id)).toBe(true)
    await confirmPendingVotesForUser(payload, users.existing.id, { pendingVoteId: row.id })
    expect(await places('Podvržený tip')).toHaveLength(0)
  })

  it('re-submitting without a suggestion clears the earlier one', async () => {
    const base = {
      chataId: chata.id,
      userId: users.existing.id,
      name: 'Vitest existing',
      dateOptionIds: [dateOptionId],
      accommodationOptionIds: [] as number[],
      source: 'email' as const,
      autoConfirm: false,
    }
    await upsertPendingVote(payload, { ...base, proposal: proposal('Zrušený tip') })
    const row = await upsertPendingVote(payload, { ...base, proposal: null })
    expect(row.proposal?.name ?? null).toBeNull()
  })

  it('a suggestion the poll already has just ticks it', async () => {
    const result = await recordVote(payload, {
      chataId: chata.id,
      user: users.katka,
      dateOptionIds: [dateOptionId],
      accommodationOptionIds: [],
      proposal: { ...proposal('od SPRÁVCE') },
    })
    expect(result.ok && result.proposalCreated).toBe(false)
    expect(result.ok && result.accommodationOptionIds).toContain(adminPlace.id)
  })

  it('planning closed: no vote and no option', async () => {
    await payload.update({
      collection: 'chatas',
      id: chata.id,
      depth: 0,
      context: { triggerAfterRead: false },
      data: { planningEnabled: false },
    })
    try {
      const result = await recordVote(payload, {
        chataId: chata.id,
        user: users.tomas,
        dateOptionIds: [dateOptionId],
        accommodationOptionIds: [],
        proposal: proposal('Pozdní tip'),
      })
      expect(result).toEqual({ ok: false, error: 'planning-closed' })
      expect(await places('Pozdní tip')).toHaveLength(0)
    } finally {
      await payload.update({
        collection: 'chatas',
        id: chata.id,
        depth: 0,
        context: { triggerAfterRead: false },
        data: { planningEnabled: true },
      })
    }
  })
})
