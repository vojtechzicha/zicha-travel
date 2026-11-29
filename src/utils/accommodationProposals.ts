import { after } from 'next/server'
import type { Endpoint, Payload, PayloadRequest } from 'payload'
import { canManageChata, refId } from '../lib/access'
import { linkedParticipantIds } from '../lib/expenseAuthoring'
import { sendAppEmail } from '../lib/email'
import { accommodationProposalAdminEmail } from '../lib/planningVoteEmail'
import {
  MAX_ACCOMMODATION_OPTIONS,
  canEditAccommodation,
  existingProposalMatch,
  parseAccommodationProposal,
  type AccommodationProposalInput,
} from '../lib/planning'
import { RATE_LIMITS, checkRateLimit, rateLimitResponse } from '../lib/rateLimit'
import { claimDecisionMakers } from './claimRequests'
import { withAccommodationLock } from './accommodationLock'

// "Navrhnout ubytování" (docs/PRD-planovani.md): while a chata is in
// planning, its participants suggest places of their own next to the ones
// the admin entered. The collection's own access stays admin-only; these
// endpoints authorize the caller themselves and write only the whitelisted
// fields (name, link, location, description, available dates). The chata,
// the photo and who suggested it never come from the request body.

type Json = Record<string, unknown>

async function readBody(req: PayloadRequest): Promise<Json> {
  try {
    const body = (await req.json?.()) ?? {}
    return typeof body === 'object' && body !== null ? (body as Json) : {}
  } catch {
    return {}
  }
}

const error = (code: string, status: number) => Response.json({ error: code }, { status })

/** What the caller may do in a chata that is (still) being planned. */
async function planningContext(req: PayloadRequest, chataId: number) {
  const chata = await req.payload
    .findByID({
      collection: 'chatas',
      id: chataId,
      depth: 0,
      overrideAccess: true,
      context: { triggerAfterRead: false },
    })
    .catch(() => null)
  if (!chata) return null
  const participants = await req.payload.find({
    collection: 'participants',
    where: { chata: { equals: chataId } },
    // oldest first: a suggestion is the account's own, not a child's
    sort: 'createdAt',
    limit: 1000,
    depth: 0,
    overrideAccess: true,
  })
  const own = req.user ? linkedParticipantIds(req.user.id, participants.docs).map(Number) : []
  const canManage = req.user ? canManageChata(req.user, chataId) : false
  return { chata, participants: participants.docs, own, canManage }
}

async function chataOptions(payload: Payload, chataId: number, req?: PayloadRequest) {
  const [dates, places] = await Promise.all([
    payload.find({
      collection: 'trip-date-options',
      where: { chata: { equals: chataId } },
      limit: 100,
      depth: 0,
      overrideAccess: true,
      req,
    }),
    payload.find({
      collection: 'trip-accommodation-options',
      where: { chata: { equals: chataId } },
      limit: 200,
      depth: 0,
      overrideAccess: true,
      req,
    }),
  ])
  return { dateIds: dates.docs.map((d) => d.id), places: places.docs }
}

/** The same place twice (same link, or same name) is almost always a
 *  double tap or two people finding one listing: point at the first. */
function duplicateOf(
  places: Array<{ id: number; name: string; url?: string | null }>,
  value: AccommodationProposalInput,
  exceptId?: number,
): number | null {
  return existingProposalMatch(places, value, exceptId)?.id ?? null
}

const fields = (value: AccommodationProposalInput) => ({
  name: value.name,
  url: value.url,
  locationNote: value.locationNote,
  description: value.description,
  dateOptions: value.dateOptionIds,
})

/** Loads the option behind `/:id/proposal` and checks the caller may change it. */
async function editableOption(req: PayloadRequest) {
  if (!req.user) return { ok: false as const, response: error('unauthorized', 401) }
  const id = Number(req.routeParams?.id)
  if (!Number.isInteger(id) || id <= 0) return { ok: false as const, response: error('not-found', 404) }
  const option = await req.payload
    .findByID({ collection: 'trip-accommodation-options', id, depth: 0, overrideAccess: true })
    .catch(() => null)
  if (!option) return { ok: false as const, response: error('not-found', 404) }
  const chataId = Number(refId(option.chata))
  const ctx = await planningContext(req, chataId)
  if (!ctx) return { ok: false as const, response: error('not-found', 404) }
  const proposedBy = option.proposedBy != null ? Number(refId(option.proposedBy)) : null
  if (
    !canEditAccommodation({
      canManage: ctx.canManage,
      proposedByParticipantId: proposedBy,
      ownParticipantIds: ctx.own,
    })
  ) {
    return { ok: false as const, response: error('forbidden', 403) }
  }
  // once the trip is booked the poll is history: only admins touch it
  if (ctx.chata.planningEnabled !== true && !ctx.canManage) {
    return { ok: false as const, response: error('planning-closed', 409) }
  }
  return { ok: true as const, option, chataId, ctx }
}

export const proposeAccommodationEndpoint: Endpoint = {
  path: '/propose',
  method: 'post',
  handler: async (req) => {
    if (!req.user) return error('unauthorized', 401)
    const body = await readBody(req)
    const chataId = Number(body.chataId)
    if (!Number.isInteger(chataId) || chataId <= 0) return error('invalid-chata', 400)

    const limit = checkRateLimit(
      `accommodation-propose:user:${req.user.id}`,
      RATE_LIMITS.accommodationProposalPerUser,
    )
    if (!limit.allowed) return rateLimitResponse(limit)

    const ctx = await planningContext(req, chataId)
    if (!ctx) return error('not-found', 404)
    if (ctx.chata.planningEnabled !== true) return error('planning-closed', 409)
    if (!ctx.canManage && ctx.own.length === 0) return error('not-participant', 403)

    const proposedBy = ctx.own[0] ?? null
    // read, check and create under the chata's places lock: two people
    // suggesting at once must not both pass the duplicate and cap checks
    const outcome = await withAccommodationLock(req.payload, chataId, async (txReq) => {
      const { dateIds, places } = await chataOptions(req.payload, chataId, txReq)
      const parsed = parseAccommodationProposal(body, dateIds)
      if (!parsed.ok) return { ok: false as const, response: error(parsed.error, 400) }
      const duplicate = duplicateOf(places, parsed.value)
      if (duplicate != null) {
        return {
          ok: false as const,
          response: Response.json({ error: 'duplicate', id: duplicate }, { status: 409 }),
        }
      }
      if (places.length >= MAX_ACCOMMODATION_OPTIONS) {
        return { ok: false as const, response: error('too-many', 409) }
      }
      const created = await req.payload.create({
        collection: 'trip-accommodation-options',
        data: { chata: chataId, proposedBy, ...fields(parsed.value) },
        depth: 0,
        overrideAccess: true,
        req: txReq,
      })
      return { ok: true as const, id: created.id, value: parsed.value }
    })
    if (!outcome.ok) return outcome.response

    const notify = () =>
      notifyAdminsOfProposal(req.payload, {
        chataId,
        proposerUserId: req.user!.id,
        proposerName:
          ctx.participants.find((p) => p.id === proposedBy)?.name ?? req.user?.name ?? '',
        value: outcome.value,
      })
    try {
      after(notify)
    } catch {
      await notify()
    }
    return Response.json({ ok: true, id: outcome.id })
  },
}

export const updateProposalEndpoint: Endpoint = {
  path: '/:id/proposal',
  method: 'patch',
  handler: async (req) => {
    const found = await editableOption(req)
    if (!found.ok) return found.response
    const body = await readBody(req)
    return withAccommodationLock(req.payload, found.chataId, async (txReq) => {
      const { dateIds, places } = await chataOptions(req.payload, found.chataId, txReq)
      const parsed = parseAccommodationProposal(body, dateIds)
      if (!parsed.ok) return error(parsed.error, 400)
      const duplicate = duplicateOf(places, parsed.value, found.option.id)
      if (duplicate != null) {
        return Response.json({ error: 'duplicate', id: duplicate }, { status: 409 })
      }
      // no dates in the request = leave the stored availability alone
      const { dateOptions, ...rest } = fields(parsed.value)
      await req.payload.update({
        collection: 'trip-accommodation-options',
        id: found.option.id,
        data: body.dateOptionIds === undefined ? rest : { ...rest, dateOptions },
        depth: 0,
        overrideAccess: true,
        req: txReq,
      })
      return Response.json({ ok: true, id: found.option.id })
    })
  },
}

export const deleteProposalEndpoint: Endpoint = {
  path: '/:id/proposal',
  method: 'delete',
  handler: async (req) => {
    const found = await editableOption(req)
    if (!found.ok) return found.response
    // votes for it lose just this place (the rels rows cascade)
    await req.payload.delete({
      collection: 'trip-accommodation-options',
      id: found.option.id,
      overrideAccess: true,
    })
    return Response.json({ ok: true })
  },
}

/**
 * Heads-up to the chata's admins and the superadmins, minus the proposer's
 * own account. Best-effort like the vote heads-up: a lost email never
 * loses the suggestion.
 */
export async function notifyAdminsOfProposal(
  payload: Payload,
  args: {
    chataId: number
    proposerUserId: number | string
    proposerName: string
    value: AccommodationProposalInput
  },
): Promise<void> {
  try {
    const [chata, admins] = await Promise.all([
      payload.findByID({
        collection: 'chatas',
        id: args.chataId,
        depth: 0,
        context: { triggerAfterRead: false },
        overrideAccess: true,
      }),
      claimDecisionMakers(payload, args.chataId),
    ])
    const recipients = admins.filter(
      (admin) => admin.email && String(admin.id) !== String(args.proposerUserId),
    )
    if (recipients.length === 0) return
    const domain = chata.domains?.[0]?.domain
    const email = accommodationProposalAdminEmail({
      chataName: chata.name,
      proposerName: args.proposerName || 'Někdo',
      placeName: args.value.name,
      locationNote: args.value.locationNote,
      url: args.value.url,
      description: args.value.description,
      chataUrl: domain ? `https://${domain}` : `https://zicha.travel/${chata.slug}`,
    })
    for (const admin of recipients) {
      try {
        await sendAppEmail(payload, { to: admin.email as string, ...email })
      } catch (err) {
        payload.logger.error({ err, admin: admin.id }, 'Failed to send proposal notification')
      }
    }
  } catch (err) {
    payload.logger.error({ err, chata: args.chataId }, 'Failed to notify admins of a proposal')
  }
}
