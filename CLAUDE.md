# Chata Expense Tracker - Development Notes

## Project Overview

A Payload CMS-based expense tracking system for managing group trips and shared expenses. Allows participants to track expenses, prepayments, and automatically calculate who owes what.

> **Schema changes — binding rule.** Every database schema change is a
> **Payload migration** in `src/migrations`, generated with
> `pnpm migrate:create <name>` and applied by the Vercel build
> (`pnpm migrate`). Never write schema DDL anywhere else: not in a script,
> not in `scripts/db-post-migrate.mjs` (per-deploy data upkeep only), not as
> SQL run by hand against production or preview. The old scheme — the
> hand-maintained `NEW_SCHEMA_DDL` in `scripts/migrate-payer-polymorphic.mjs`
> and `pnpm migrate:payer` — was retired on 2026-11-01 and must not be
> brought back; `tests/int/migrations.int.spec.ts` fails if it is. Follow
> "Schema migrations" below.

## Architecture

### Collections

1. **Chatas** (`src/collections/Chatas.ts`)
   - Main entity representing a trip/event
   - Contains banking info, trip details, accommodation info
   - Has an `afterRead` hook that calculates expense statistics
   - References: Participants (banker, bedroom occupants), Users (assignedUsers)

2. **Participants** (`src/collections/Participants.ts`)
   - People involved in a trip
   - Belongs to a specific Chata
   - Contains banking information for settlements
   - Czech declension ("skloňování"): optional `akuzativ` ("Katku") and
     `vokativ` ("Katko") name forms. Frontend uses the accusative where
     grammar needs it (invitation texts: "Vojta zve Katku", "platíš za
     Katku") via `src/lib/czechNames.ts`, always falling back to `name`;
     `vokativ` feeds the homepage greeting. Both are Czech-only: the
     locale-aware helpers return the plain nominative name in English
   - "Copy from" prefill (`components/CopyFromParticipantButton.tsx`, UI
     field shown only on create): pick any participant across chatas
     (labelled "Name (Chata)") and prefill name, declension forms and
     banking info — for people who repeat across trips. Trip-specific
     fields (chata, paidBy, hasPet) are never copied
   - Bulk variant on the Chata edit form ("Prefill participants",
     `src/collections/Chatas/components/PrefillParticipantsButton.tsx`):
     multiselect participants from previous chatas →
     `POST /chatas/:id/prefill-participants` creates them as new
     participants of that chata, copying the same fields; names already
     present in the chata are skipped (dedupe is case-insensitive,
     application-level — the compound unique constraint isn't in the DB)
   - `account`: optional link to a frontend user (`users`). A participant
     belongs to at most ONE user; one user may own many participants, even
     in the same chata (parent + children). The edit form offers "Create
     account from email..." (`POST /participants/:id/create-account`) —
     creates/links a `role: user` account without sending any email
   - `paidBy` ("platí za něj/ni"): standing arrangement — this participant's
     expense shares are covered by another participant (e.g. a child).
     Materialized as `auto: true` invitation rows on expenses: a create hook
     adds them to new expenses; the "apply retroactively" button
     (`POST /participants/:id/apply-paid-by`) reconciles existing ones.
     Sync logic in `src/utils/paidByInvitations.ts`. See `docs/PRD-pozvani.md`

3. **Expenses** (`src/collections/Expenses.ts`)
   - Individual expenses paid by participants
   - Supports equal split (ALL) or weighted split
   - References: Chata, Participant (payer), Participants (weights)
   - `attachments` ("účtenky"): hasMany upload → `ExpenseAttachments`.
     Shown on the expense card as small thumbnails (images open a lightbox,
     portaled to `body` — glass-card `backdrop-filter` would clip
     `position: fixed`) and PDF chips
   - `invitations` array ("pozvání"): `{ host, guest, auto }` rows — the
     host covers the guest's share of this expense. A host can invite
     multiple guests; each guest at most once per expense; `host ≠ guest`
     (validated). Participants only. `auto: true` marks standing rows
     managed from `Participant.paidBy` (hidden on the expense card; only
     manual one-off invites show a badge). See `docs/PRD-pozvani.md`
   - **Frontend authoring** ("výdaje od účastníků"): signed-in frontend
     accounts (role `user`) may create expenses and edit/delete their OWN
     ones. `authoredBy` (relationship to `users`, `maxDepth: 0` so the
     public read API never populates the user/email) is stamped by a
     beforeChange hook on every authenticated create; the same hook
     enforces for role `user`: chata must contain one of their linked
     participants, the payer must be a participant of that chata, and the
     chata can never be moved. Pure rules live in
     `src/lib/expenseAuthoring.ts`
     (unit-tested in `tests/int/expenseAuthoring.int.spec.ts`). UI:
     `ExpenseComposer.tsx` — mobile 3-step wizard (bottom-sheet entry
     "Vyfotit účtenku"/"Zadat ručně" → co a kolik → kdo se dělí →
     shrnutí s pozváními) and desktop modal, opened from a fixed FAB
     ("Přidat výdaj") in the Finance view; own expense cards get a
     "Přidáno tebou" footer with Upravit/Smazat (inline confirm).
     Split modes: rovným dílem / podíly / přesné částky (weights summing
     to the total; untouched rows auto-absorb the remainder,
     "dopočítáno"). Planned expenses ("zatím nezaplaceno", `isPlanned`) are
     authored here too: a switch under the amount, and on your own planned
     card an "Už zaplaceno" button that reopens the composer with the switch
     off and today's date (`markPaid` prop) so the real amount and the
     receipt land with the payment. Planned → paid is a ONE-WAY door: the
     switch only renders while creating or while the expense is still
     planned (`plannedEditable`), and `isPlanned` is left out of the PATCH
     otherwise, so a paid expense can't revert with one stray tap (delete
     and re-add instead). Admin-entered planned expenses stay
     admin-only — updates need `authoredBy`. Receipt photos are downscaled client-side
     (`src/lib/imageDownscale.ts`) before the REST upload — Vercel caps
     request bodies at ~4.5 MB. Saving goes through the Payload REST API
     (`POST/PATCH/DELETE /api/expenses`, `POST /api/expense-attachments` —
     attachment create is open to any signed-in account); the slug API's
     `viewer` gained `userId` for the ownership check
   - **"Výdaj za jiného plátce"** (`approvalStatus`, `approvalNote`,
     `approvalDecidedBy/At`, `payerAccount`): a frontend account may record
     an expense SOMEBODY ELSE paid — a quiet "Zaplatil to někdo jiný?" link
     under the payer chips reveals the rest of the chata as a second chip
     row, participants AND joint accounts. The expense is stored `pending`:
     hidden from the journal (slug API ships it only to the author, the
     accounts speaking for the payer, the banker and chata admins; REST read
     access hides it too) and skipped by `calculateStats`, until somebody
     confirms it. Who that is comes from `payerAccountIds` in
     `src/lib/expenseAuthoring.ts` (the participant's own account, or EVERY
     member account of a paying joint account) plus the banker and the
     chata's admins — and because `Chata.banker` is optional and may have no
     account, the composer note only promises "pokladník" when one exists,
     falling back to "správce chaty". Confirming happens on the expense card
     (pending cards ignore the moje/vše filter) or through the signed link in
     the "Sedí to?" email (`POST /api/expenses/decide`, page
     `/expenses/decide`, 14-day token in `src/lib/expenseApproval.ts`, side
     effects in `src/utils/expenseApproval.ts`). Editing such an expense puts
     it back in the queue. `payerAccount` (the paying PARTICIPANT's account,
     null for joint accounts, re-stamped by a Participants afterChange hook)
     makes the expense theirs to confirm, edit and delete; joint-account
     members may confirm or reject but not edit, since a shared wallet has no
     owner. Admin-entered expenses are approved from the start. See
     `docs/PRD-vydaj-za-jineho.md`
   - **"Soukromý výdaj"** (`isPrivate`, `privateSettlements`): a gift/surprise
     visible ONLY to its payer + split members + superadmins — chata admins
     and a non-member banker included in "nobody" (the surprise target could
     be either). Excluded from `calculateStats` entirely (pot, Přehled Σ,
     homepage `_stats` unchanged); settled member→payer directly (QR to the
     payer's own account, manual per-member marks via the transactional
     `POST /api/expenses/private-settle`, batch for netting). Invariants
     (participant payer owned by the creator, weighted split, positive
     amount, no invitations, NO receipts in v1, forced `approved`, one-way
     door: create-only flag, declassify allowed, public→private rejected,
     debt-signature edits clear marks) run in the FIRST beforeChange hook for
     every writer; pure rules + the private-layer math (shares, netting
     hints, banker combine hint) in `src/lib/privateExpenses.ts`
     (unit-tested; role matrix in `tests/int/privateExpensesApi.int.spec.ts`).
     Slug API filters per viewer (`canViewPrivateExpense`) and widens bank
     fields to members for the QR (`visiblePrivatePayerIds`). UI: purple
     switch/notes in the composer, purple badge + circle footer on the card,
     `PrivateExpensesCard.tsx` under the PersonView summary. See
     `docs/PRD-soukromy-vydaj.md`

4. **Prepayments** (`src/collections/Prepayments.ts`)
   - Money transfers between participants and banker
   - Types: advance, supplement, refund, distribution
   - References: Chata, Participant (from)
   - **Recorded by the banker, not just in admin** ("Zapsat platbu"): the
     account linked to the chata's banker participant, plus chata admins,
     create/edit/delete prepayments of that chata from the Finance view and
     through Claude (`record_/update_/delete_prepayment`). Create access is
     "signed in"; the beforeChange hook checks banker-or-admin for the target
     chata AND (on update) the chata the row came from, so the banker can't
     move a row elsewhere; update/delete access is chata-scoped
     (`bankerChataIds` from `listItemRules.ts`). Admin-role writers keep their
     free hand; everybody else must keep the sign matching the type
     (advance/supplement > 0, refund/distribution < 0, non-zero, ≤ 1 000 000).
     Pure rules in `src/lib/prepayments.ts`, tests
     `tests/int/prepaymentsApi.int.spec.ts`. UI: `PrepaymentEditor.tsx`
     (bottom sheet / modal), opened from the "Zapsat platbu" pill in the
     Historie plateb card (rows open the editor), and from the "Přišlo" /
     "Posláno" pills on the banker's settlement lists, prefilled with the
     whole balance ("Přišlo" is a záloha until the trip is over, then a
     doplatek). Who sees the controls = `canApproveAll` in FinanceView
     (chata admins + the banker's account), the same circle as on the server

5. **JointAccounts** (`src/collections/JointAccounts.ts`)
   - "Společný účet" — a shared bank account of 2+ participants, defined per Chata
   - Can be the payer of an Expense or sender of a Prepayment (both fields are
     polymorphic: `relationTo: ['participants', 'joint-accounts']`)
   - A joint-account payment is attributed **equally** to its members in
     `calculateStats`; all balances and settlement stay per person and no
     payment is ever made to the joint account itself
   - Expense weights stay participants-only by design
   - Validation: min 2 members, each participant in at most one joint account
     per chata
   - See `docs/PRD-spolecny-ucet.md` for the full design and the approved math

6. **ExpenseAttachments** (`src/collections/ExpenseAttachments.ts`)
   - Admin group: System (infrastructure, not day-to-day expense tracking)
   - Upload collection for receipts ("účtenky") attached to expenses —
     images + PDF only, no required alt text. Reading needs a signed-in
     account (see Compliance) and the Supabase bucket is PRIVATE, so a
     file is reachable only through Payload's
     `/api/expense-attachments/file/...` route, never by bucket URL
   - Separate from `media` (icons/backgrounds) so field uploads stay quick;
     `mimeTypes: ['image/*', ...]` keeps the mobile file picker offering
     "Take Photo" — that's the camera path, no custom admin component
   - No generated `imageSizes`: with S3 `clientUploads` the file bypasses
     the server, so sharp resizing would only run on some deployments; the
     frontend renders originals scaled down with `loading="lazy"` instead
   - S3 plugin: registered with prefix `expense-attachments`;
     `clientUploads: true` (plugin-wide) uploads straight from the browser
     to the bucket — Vercel serverless caps request bodies at ~4.5 MB,
     which phone photos exceed. No effect where the plugin is disabled
     (local dev)
   - The table includes the plugin's `prefix` column (S3-enabled shape),
     which is why `pnpm migrate:create` always generates with S3 switched on

7. **ClaimRequests** (`src/collections/ClaimRequests.ts`)
   - "Žádosti o propojení" — a signed-in account claiming a participant as
     themselves ("Jsi to ty?"); admin approval links `Participant.account`
   - Claimable = participant not locked (no account, or a never-logged-in
     one); a pending claim does NOT lock the participant — rival requests
     coexist and approving one auto-rejects the rest (with emails)
   - Auto-approval ("známá tvář"): only a linked participant in a DIFFERENT
     chata + an unlinked target — same-chata links never auto-approve.
     Chata admins auto-approve themselves. Pure rules in
     `src/lib/claimRequests.ts` (unit-tested), side effects in
     `src/utils/claimRequests.ts`, driven by collection hooks so the decide
     endpoint, admin panel and auto-approval share one code path
   - Decide links in admin emails are per-recipient JWTs (7 days) leading
     to `/claims/decide` — the decision is a POST (mail scanners prefetch
     GETs). Rejection requires a reason (emailed). Read access NOT public
     (rows link user emails); daily cron `/api/claim-requests/remind`
     (`CRON_SECRET`) nudges admins once after 3 days. See `docs/PRD-claim.md`

8. **Users** (`src/collections/Users.ts`)
   - Roles: `superadmin` (everything), `admin` (only their `assignedChatas`),
     `user` (frontend only — NO admin-panel access, gated by `access.admin`)
   - Frontend users are linked from `Participant.account`; the Users form
     shows the links via a `participants` join field
   - Auth: always-registered `app-jwt` cookie strategy (JWT signed with
     `PAYLOAD_SECRET`) shared by OAuth (Microsoft, Google, Apple) AND
     magic-link logins; local email+password strategy only exists where no
     OAuth provider's env vars are set (dev bootstrap). Magic-link state lives in hidden
     `loginToken`/`loginTokenExpires` fields (sha256 hash, 15min TTL)
   - See `docs/PRD-uzivatele.md` for the full auth/roles design

9. **TripDateOptions / TripAccommodationOptions / TripVotes**
   (`src/collections/TripDateOptions.ts`, `TripAccommodationOptions.ts`,
   `TripVotes.ts` — admin group "Planning")
   - The planning phase ("Plánujeme", `docs/PRD-planovani.md`): while
     `Chata.planningEnabled` is on, the frontend shows ONLY the
     `PlanningView` poll (plus the chata's custom tabs, e.g. "Okolí") —
     candidate date windows, candidate cottages (optionally limited to
     some windows; empty `dateOptions` = all; a photo gallery from
     `image` + `photos` in the shared `PhotoLightbox`, which swipes on
     phones), a "Kde to bude" map, and a vote form. The map
     (`PlanningMap.tsx`, pure maths in `src/lib/staticMap.ts`) is static
     OpenStreetMap tiles as `<img>`s with the options' `lat`/`lng` as
     numbered pins (numbers match the cards) and the chata destination as
     a labelled pin; + / −, pinch and Ctrl/⌘ + wheel zoom it out to
     Central Europe, drag pans, "Zpět na chalupy" re-fits; cards link to
     Mapy.com. **"Navrhnout ubytování"**: participants of the chata (and
     chata admins) suggest places of their own through
     `POST /api/trip-accommodation-options/propose` and edit/delete their
     own via `/:id/proposal` (admins any); the endpoints whitelist name,
     link (http(s) only), location, description and dates and stamp
     `proposedBy`; admins get an email. Rules in `src/lib/planning.ts`,
     endpoints in `src/utils/accommodationProposals.ts`, MCP tools
     `propose_/update_/delete_accommodation`; see the PRD. People not in
     the trip yet suggest WITH their vote ("Navrhnout jiné místo" in the
     vote dialog): the suggestion follows the vote's trust path (pending
     row `proposal` group / OAuth intent cookie) and the option is created
     only inside `writeVote`, under the vote lock, idempotently. No map library, CSP
     unchanged; the OSM tiles are disclosed in the policy (v8 ch. 7) and
     the outbound-calls inventory. Listing links render only when
     http(s). Anonymous voting creates the account (magic link,
     Turnstile, rate limits — same posture as claim registration) but
     records NO participant and NO vote until the magic-link click verifies
     the email: the selection rides the link's returnTo as `pv_*` intent
     params and the signed-in auto-submit in PlanningView records it. The
     group so assembled carries over when the admin books the trip and
     unticks the flag
   - `POST /api/trip-votes/submit` upserts one vote per participant;
     name collisions refuse with `name-taken` (identity linking stays the
     claim flow's job). Options are public read; votes are NOT (admins +
     own votes only) — the slug API ships `planning.votes` only to chata
     admins and viewers with a linked participant here, everyone else gets
     the anonymous `voteCount` plus a "results after voting" hint. Every
     vote `recordVote` commits (new or changed, direct or via a confirmed
     pending row) emails the chata's admins + superadmins — Czech-only
     `voteAdminNotificationEmail`, sent post-commit and post-response
     (next/server `after()`), best-effort, the voter's own account skipped
   - Pure rules (`accommodationAvailableFor`, `validateVoteSelection`,
     `canSeePlanningResults`, `tallyVotes`, `planningMonthsLabel`) in
     `src/lib/planning.ts`, unit-tested in `tests/int/planning.int.spec.ts`;
     strings in the `planning` i18n namespace
   - **Nepotvrzené hlasy** (`PendingVotes.ts`, slug `pending-votes`): an
     anonymous vote is filed as a ROW (name, selection, the account created
     or reused for the email, `status`, `issue`, `source`), never as URL
     params on the account's single magic-link slot. It becomes a trip-vote
     the moment its owner signs in ANY way when `autoConfirm` is set (the
     submission created the account, or same-browser OAuth intent):
     `confirmPendingVotesForUser` (`src/utils/pendingVotes.ts`) runs from
     the magic-link verify, every OAuth callback, Payload's afterLogin, the
     vote link itself and the slug API (self-heal). A row filed against an
     account that ALREADY existed is untrusted: an ordinary sign-in only
     reveals it (`planning.pendingVote.needsApproval`, dialog prefilled with
     a discard link → `/pending/discard`); only the emailed link records it.
     `recordVote` holds a `pg_advisory_xact_lock` per (account, chata) and
     `trip_votes_participant_uq` backs it. The
     emailed link is a 7-day, SINGLE-USE JWT bound to the row AND its
     `submissionKey` (`src/lib/pendingVotes.ts`; `claimVoteLink` spends it
     with one `UPDATE … RETURNING`, stale keys refused) landing on
     `/votes/confirm` (summary + one POST button,
     scanner-safe); the subject carries the vote. One pending row per
     account and chata is a partial unique index (`pending_votes_user_chata_pending_uq`,
     kept by the production-alignment migration). The dialog offers Google/Apple/Microsoft
     BEFORE email: the selection rides the signed 10-minute
     `oauth-vote-intent` cookie and the OAuth callback may create the account
     for it, the ONE case OAuth creates users. `recordVote` is the single
     writer of trip-votes (signed-in submit + confirmation, both send the
     displayed `participantId`); `/withdraw { participantId }` removes one
     owned participant's vote. Retention: confirmed rows 12 months after
     confirmation, all rows in the settled-chata pass; user deletion drops
     the user's rows. Tests in `tests/int/pendingVotes.int.spec.ts`

10. **Claude connector** (`src/collections/McpConnector.ts`: `mcp-clients`,
    `mcp-grants`, `mcp-tokens`, `mcp-audit`, System group, closed to the
    API) — "Propojení s Claude", a remote MCP server at `/api/mcp` that any
    account connects to Claude (claude.ai, apps, Claude Code). Full design
    in `docs/MCP.md`. OAuth 2.1 + PKCE + dynamic registration
    (`src/lib/mcp/oauth.ts`, store interface in `store.ts`), consent at
    `/oauth/authorize` (decision via `POST /api/mcp/oauth/decide`), the
    account's connections at `/claude` (footer, signed-in only), user help
    `/napoveda/claude`. **Parity rule — binding:** tools never query with
    rules of their own; they call the site's own REST pipeline and slug API
    in-process, signed in as the account (`src/lib/mcp/loopback.ts`), so
    every access rule, hook and privacy scrub applies unchanged. A new web
    feature gets a tool in `src/lib/mcp/tools/` only by going through its
    existing endpoint; never add a connector-only write path. Every write
    goes through `audit()` into `mcp-audit`. Tokens are hashed, not JWTs:
    rotating `PAYLOAD_SECRET` does not revoke them. Legal: Anthropic is the
    user's own tool, not our processor (decision 15 in
    `docs/legal/compliance-gaps.md`, policy v7 ch. 15, terms v3 ch. 5).
    Tests: `tests/int/mcpOAuth.int.spec.ts`, `mcpConnector.int.spec.ts`

### Utilities

**calculateStats** (`src/utils/calculateStats.ts`)
- Core expense calculation logic
- Calculates per-participant balances
- Determines debtors and creditors
- Handles both equal and weighted expense splits
- `costBreakdown` includes `title`, `cost`, and `weight` for each expense
- Joint-account ("společný účet") payments/prepayments are decomposed into
  equal per-member shares before the per-person math runs; a prepayment share
  from the banker (including the banker's share of a joint-account prepayment)
  is skipped as pot-internal. Covered by `tests/int/calculateStats.int.spec.ts`
  (zero-sum invariant asserted in every fixture)
- Expenses whose `approvalStatus` is anything but `approved` (a "výdaj za
  jiného plátce" nobody has confirmed) are dropped before any of the maths,
  so every consumer — chata hook, homepage batch, slug API, overview —
  ignores them without knowing about the feature. A missing value (legacy
  rows) counts as approved
- `normalizePayerRef`/`transformJointAccount` normalize Payload's polymorphic
  payer/from values for the hook and API routes;
  `populateExpenseParticipants` maps bare participant IDs inside weights and
  invitations to `{ id, name }` (depth-0 reads)
- Invitations ("pozvání"): after the normal split, each guest's ORIGINAL
  share moves to their direct host (single hop — chains don't roll up,
  cycles are harmless). Payment credit is untouched; unknown hosts leave
  the share with the guest so the zero-sum invariant holds. Guest
  breakdown entries get `invitedBy`, host entries `invitedGuest`. See
  `docs/PRD-pozvani.md` for the full design and edge cases

**PersonView** (`src/app/(frontend)/components/PersonView.tsx`)
- Main participant detail/finance view component
- Layout matches the original legacy PoC PersonView
- Summary box with colored background (blue=banker, green=settled/positive, red=negative)
- Includes: prepayment rows, expandable fair share breakdown, result section, history section

### Chata detail tabs ("Detail chaty — finál" redesign) + dark mode

The Informace / Organizace / Účastníci tabs render one "white sheet"
document (design docs `Detail chaty - finál.dc.html` and `Organizace a
účastníci - finál.dc.html` in the claude.ai/design project): serif section
headings, phase-driven ordering, optional modules that don't render without
data. Shared building blocks in `SheetUi.tsx` (Sheet, SheetHeading,
StatStrip, AccentCard, PersonChip, StatusBadge…); derived data in
`utils/tripData.ts` (trip phase before/during/after, bed & car assignments,
"kdo přijede kdy" groups, person-nights — all unit-computed from the slug
API payload, no new endpoints).

- **InformationView**: hero termín + countdown badge (before), "Právě
  probíhá · do neděle" (during, with a "Dnes" box from `program` +
  arrivals), "Proběhla" recap from `calculateStats` (after: total, na
  osobonoc, expense count, largest). Personal card ("Tvoje karta" /
  "Tvoje vyrovnání") only for signed-in linked participants; anonymous
  visitors get a login hint. Weather (`TripWeather.tsx`) fetches
  Open-Meteo client-side — only when `destinationLat/Lng` are set AND the
  trip is within the ~16-day forecast horizon; fails silently. The hero
  "Výlet do kalendáře" link fills the all-day Google event's description
  from the chata: destination, nights + check-in/out, people, basic info,
  program, packing list, contacts, participant names, plus links to this
  page (`window.location`) and the shared album. `privateInfo` is never in
  it (the event leaves for Google). Blocks with no data disappear, headings
  included — `calendarDetails`/`joinParts` in `src/lib/tripCalendar.ts`
  (escaping + the `<b>`/`<br>` markup Google renders), unit-tested.
- **OrganizationView**: beds + occupants always visible (no expanding),
  night timeline only for partial stays, free places stated openly and
  hidden after the trip, viewer's bed/car highlighted in the theme color,
  cars show driver/front/back + `seats` occupancy + equipment chips,
  participants in no car are listed with a pointer to Informace.
  **Frontend editing** (beds + shared cars; public transport stays
  admin-only): a signed-in participant places/moves/removes THEIR OWN
  participants (a parent and a child); the banker and chata admins
  ("organizers") move anybody. Beds: pick a free place for the whole stay
  (per-night mode also picks nights), room `maxSleepingSpaces` is the
  per-night limit, rooms/beds stay admin-defined. Cars: anyone offers their
  own car (becomes driver; one car per driver, a driver can't ride
  elsewhere), others take front/back seats up to `seats` (driver
  included); the driver or an organizer edits/withdraws it. Placing MOVES
  (one bed per night, one seat). One endpoint `POST /api/chatas/:id/
  organization` with an `action` (`bed.place|bed.leave|car.offer|
  car.update|car.remove|car.seat|car.leave`), run in a transaction holding
  a `pg_advisory_xact_lock` on the chata so the last free place has one
  winner. Pure rules in `src/lib/organizationEditing.ts`; tests
  `tests/int/organizationEditing.int.spec.ts` (rules) and
  `organizationApi.int.spec.ts` (role matrix + race, real DB).
  **Deleted participants**: the rozpis rows (bed occupants, car driver and
  passengers, transport riders) require a participant, but deleting one
  only nulls the reference in the database, and Payload then refuses EVERY
  save of that chata, other people's frontend edits included (a production
  outage on /pratele, 2026-11-10). So a Participants beforeDelete hook
  (`src/utils/organizationCleanup.ts`) takes them out first, their car
  with them, and the organization endpoint sweeps rows orphaned earlier
  (`withoutParticipant`) and saves the repair with the action.
- **ParticipantsView**: cards with account-link status; for anonymous
  visitors this is the claim-flow entry ("To jsem já" on unlinked names,
  reusing ClaimFlow; same eligibility rules as the Finance banner).
- **Dark mode** (chata detail + Finance only, not other screens):
  `@custom-variant dark` in styles.css keys off `data-app-theme="dark"`,
  set on the ChataView wrapper by `utils/useAppTheme.ts` (localStorage
  `zt_theme`, defaults to prefers-color-scheme; toggle in the Header).
  Components portaled to `document.body` (ExpenseComposer, ClaimFlow
  modals, ExpenseCard lightbox) set `data-app-theme` on their portal roots
  themselves — they escape the wrapper. QR codes stay on white in both
  themes (scannability).
- The trip-guide metadata lives on the chata (all optional): checkIn/
  checkOutTime, destinationLat/Lng, packingItems, amenities (✓/✗ chips),
  program (day-only date + text), surroundings (place|trip), contactRules,
  sharedAlbumUrl, privateInfo, sharedCars[].seats,
  publicTransportOptions[].riders.
- **Tentative dates** ("orientační termín", `tripDatesTentative` +
  `tripPlannedNights`): for far-away trips booked long ahead,
  tripDateFrom/To only bound the WINDOW the trip will fall into and the
  stay length lives in `tripPlannedNights` (validated to fit the window).
  `getTripNights` returns the planned count, `getTripPhase` never says
  "during" (before until the window closes, then after), `bucketChatas`
  keeps the chata in "upcoming" even mid-window. UI: hero shows a window
  box ("červenec 2027", full-month windows collapse via
  `tentativeWindowLabel`) with a "Termín upřesníme" badge instead of
  countdown + arrival/departure; homepage cards show the same "Termín
  upřesníme" badge in the countdown's corner plus `tentativeDateLabel`
  WITHOUT its note ("červenec 2027 · 10 nocí" — `includeNote: false`),
  and the card meta line wraps instead of truncating as a fallback;
  calendar links, weather and per-night weekday labels are suppressed
  until the dates are fixed (untick the box + set real dates, planned
  nights is ignored afterwards). Label helpers live in
  `src/lib/chataSelection.ts` with the other date grammar; tests in
  `tests/int/tripData.int.spec.ts` + `chataSelection.int.spec.ts`.
- **"Klíče a Wi-Fi"** (`privateInfo` label+value rows): the ONE piece of
  chata data that is NOT public. Signed-in viewers see the values;
  anonymous visitors see the same rows with masked values and a sign-in
  nudge (labels are public by design — they tease what's behind the
  login); the section disappears after the trip. Gated server-side twice:
  field-level `access.read` (needs `req.user`) hides the array from
  Payload's public REST/GraphQL, and the slug API deep-scrubs every
  `privateInfo.value` in the whole payload for anonymous viewers —
  depth-2 population nests the chata doc inside participants (banker,
  occupants, riders) and expenses, so a top-level strip alone would leak.
  The contact section's "page is public" note switches to point at this
  section when rows exist.
- Shared album (`sharedAlbumUrl`) is promoted in every phase, not just the
  recap: hero action before ("Sdílené album") and during ("Přidávej fotky
  do alba"), gallery aside link always — people should add photos as the
  trip happens.
- **"Momentky z alba"** (`AlbumMoments.tsx`): a strip of up to 8 photos
  hotlinked from the shared Google Photos album, next to a "celé album"
  link — a teaser, not a replacement for the album. Phase-gated: NOT shown
  before the trip (pre-trip album content is noise; the hero already
  promotes the album link), mid-page during, and FIRST section after.
  The pre-loaded promo gallery renders in every phase but ranks below the
  momentky once the trip starts: last section during AND after — real
  trip photos beat promo shots, but the promo stays as a fallback for a
  thin album. Google killed
  third-party API access to shared albums in 2025, so
  `GET /api/chatas/:id/album-photos` fetches the PUBLIC share page
  server-side and regexes the `lh3.googleusercontent.com/pw/…` base URLs
  out of its embedded data (pure logic in `src/lib/googlePhotosAlbum.ts`,
  unit-tested; `unstable_cache`, ~6 h). Unofficial path — every failure
  returns `[]` and the widget just doesn't render. Signed-in viewers ONLY
  (endpoint 401s anonymous): the anonymous, indexable render stays
  photo-free, same posture as participant names. The fetch host-allowlists
  `photos.app.goo.gl`/`photos.google.com`/`goo.gl` so the admin-entered URL
  can't point the server anywhere else — and because share links redirect
  (goo.gl short links can point anywhere), redirects are followed manually
  with EVERY hop re-validated (`albumRedirectTarget`). `pickMoments` spreads the picks
  across the whole album; thumbnails render at `=w480`, the shared
  `PhotoLightbox` (prop type widened to `LightboxPhoto`) at `=w2048`.
  Outbound-calls inventory, zpracovatelé table and the `/soukromi` policy
  (ch. 7 paragraph, both locales + both markdowns) name the Google
  hotlink; CSP needs nothing new (`img-src https:`).
- **"Vlastní záložky"** (`customTabs`: title ≤ 24 chars, icon select,
  `content` richText): admin-authored tabs rendered after the built-in
  ones (`?view=custom&tab=<row id>`; a stale id falls back to the default
  view; shown during planning too, next to the poll). Lexical JSON, NEVER raw HTML: chata
  admins aren't all superadmins, the page is public and the session cookie
  spans every subdomain, so admin markup would be stored XSS. The field's
  editor drops relationship embeds and internal links
  (`LinkFeature({ enabledCollections: [] })`) and allows images only from
  `media` (`UploadFeature`), so receipts can't be embedded. `media` create
  is still superadmin-only: chata admins pick existing images, uploading
  new ones needs a superadmin. Frontend `CustomTabView.tsx` renders via
  `RichText` from `@payloadcms/richtext-lexical/react` with own link
  (`safeLinkHref`: http(s)/mailto/tel/same-site only) and image
  (lazy, shared `PhotoLightbox`) converters; the slug API's depth 2
  populates the image nodes. Pure helpers (`visibleCustomTabs`,
  `hasRichTextContent`, `resolveCustomTab`, `safeLinkHref`) in
  `src/lib/customTabs.ts`, tested in `tests/int/customTabs.int.spec.ts`.
- **"Nákup"** (shared shopping list + Rohlík, `Chata.shoppingListEnabled`,
  collection `shopping-items`): a tab where signed-in participants add what
  the group should have (for themselves or their own other participants,
  e.g. a child); the author edits/deletes their items, the banker and chata
  admins tidy everything, anonymous visitors read only. Enforced in the
  collection's beforeChange hook + update/delete access (`bankerChataIds`);
  `authoredBy` is maxDepth 0 and never shipped by the slug API, which sends
  `shopping` (items with `mine`/`canEdit` flags, `canAdd`, the viewer's
  participants, `shopper`) — null while disabled or planning. The BANKER
  connects their Rohlík account (OAuth on identity.rohlik.cz with dynamic
  client registration + PKCE, tokens AES-GCM-encrypted with a key derived
  from `PAYLOAD_SECRET` in the hidden `rohlik-connections` collection) and
  our server talks to Rohlík's OFFICIAL MCP server (`mcp.rohlik.cz/mcp`,
  experimental per Rohlík) to search products for everyone and to fill the
  banker's own Rohlík cart (`mergeCartLines` sums the same product).
  **Rohlík's dynamic client registration only accepts loopback redirect
  URIs** ("Redirect URI is not allowed for dynamic client registration" for
  `https://*.zicha.travel`), so connecting is a paste flow
  (`RohlikConnect.tsx`): `POST /rohlik/connect` registers a client for the
  fixed `ROHLIK_REDIRECT_URI` (`http://localhost/zicha-travel-rohlik`),
  sets the signed `rohlik-oauth-state` cookie and returns the authorize
  URL; the banker signs in on Rohlík in another tab, lands on that
  localhost address (it doesn't load), copies it and pastes it back;
  `POST /rohlik/complete` checks the state nonce against the cookie of the
  SAME page (so an installed app works too) and exchanges the code
  (`parsePastedRedirect` is lenient about how it was copied). A
  connection lasts ~30 days whatever its use (the refresh token's absolute
  lifetime, inferred: the first prod connection was gone after 30 days), so
  the banker sees "Propojit znovu" 5 days ahead (`rohlikReconnectBy`,
  `ROHLIK_CONNECTION_DAYS`; `connectedAt` is shipped to the banker only).
  A refused refresh is logged before the row goes, and is NOT fatal when a
  parallel request already rotated the pair (`getAccessToken` re-reads the
  row). Never keep a copied connection in two databases: if Rohlík rotates
  refresh tokens (`parseTokenResponse` handles both), whichever refreshes
  first kills the other.
  OAuth failures log Rohlík's own `error: error_description`. Prices stay
  current: `refreshChataPrices` (`src/utils/rohlikPriceRefresh.ts`)
  re-checks every Rohlík item via `get_product_details` (batched, ids only)
  right before each send and daily for live lists (`GET /api/rohlik-prices`,
  Vercel cron 05:00 UTC, `CRON_SECRET` or a superadmin); it stores price,
  size, `inStock` (sold out / delisted → "Teď vyprodáno" on the receipt)
  and `checkedAt`; rule `refreshedRohlik` in `src/lib/shopping.ts`. A
  failed details batch throws (`detailsCallFailed`), so a Rohlík error never
  reads as "sold out". Items sold out at the send's check skip the cart
  (`sendRoute`; only when that check worked), go on the checklist email asking for a substitute and stay
  pending for the next send. The till reminds the banker that Rohlík's
  stock and prices follow the delivery address set in their account. We
  never order or pay; free-text items stay for manual adding, and every send
  that leaves something manual (free-text items, sold-out products, lines
  Rohlík refused)
  emails the "přidej ručně" checklist to the banker, or to the chata admins
  when the banker's account has no email (`src/utils/shoppingEmail.ts`,
  builder `src/lib/shoppingEmail.ts`, Czech tykání). Emailed free-text
  items count as sent (handed over), refused and sold-out lines stay
  pending; the send
  button is live while anything is pending. Product fields are NEVER taken
  from a REST body: a new `rohlik.productId` is verified with Rohlík's
  `get_product_details` through the banker's connection and its own name,
  price and size are stored (title follows the product name); the same id
  keeps the stored values; an unverifiable id turns the item into free
  text (`verifiedRohlikProduct`). Endpoints in
  `src/collections/ShoppingItems/rohlikEndpoints.ts`, client in
  `src/lib/rohlik/`, rules in `src/lib/shopping.ts`; tests
  `tests/int/shopping.int.spec.ts` (pure) and `shoppingApi.int.spec.ts`
  (access matrix). Strings in the `shopping` i18n namespace. Legal: Rohlík
  is listed in the outbound-calls inventory and the policy's recipients.
  The people rules (who adds for whom, author edits, banker + chata admins
  tidy, server-only fields) live in `src/collections/listItemRules.ts`,
  shared with "Pivo"; the stepper and initials in `ListUi.tsx`.
  **Closing a list** ("Uzavřít nákup/objednávku", `Chata.shoppingClosedAt` /
  `beerClosedAt`): after ordering, the banker (or a chata admin) closes the
  tab via `POST /api/{shopping,keg}-items/close { chata, closed }`. A closed
  list stays readable with an "Objednáno" stamp, but the collections'
  hooks refuse every create/update/delete from the page (the banker too;
  chata admins and server-side writes pass), the Rohlík send answers 409
  and the daily price check skips it, so ordered prices stay put. "Znovu
  otevřít" (or clearing the date in the admin) reopens it.
  **"Kdo se skládá"** (opt-outs, `src/lib/listSplit.ts`, collection
  `list-opt-outs`): every item of both lists is split equally among ALL
  participants of the chata; a participant opts out of one item ("Nechci")
  or a whole list (covers later items too). Set only through
  `POST /api/list-opt-outs/set` (own participants, or anyone as banker /
  chata admin; never on a closed list); the slug API ships names to
  signed-in viewers only (anonymous get counts). An item nobody wants falls
  back to everyone. CLOSING a list writes ONE expense (`syncListExpense`,
  `src/utils/listExpense.ts`): payer = banker, planned, weights = each
  person's share in whole crowns (sum = amount, so the composer reads them
  as exact amounts), `Expense.sourceList` marks it. Closing again updates
  that row: a still-planned one gets the new estimate, a paid one keeps its
  real amount and only the shares are rescaled. Unpriced Rohlík items stay
  out of the estimate. Item and participant deletes drop their opt-outs.
- **"Pivo"** (shared keg order from Benecentrum in Benešov,
  `Chata.beerListEnabled`, collection `keg-items`): built for /pratele but
  generic. Same tab shape and people rules as "Nákup", but no shop API: the
  catalog is a STATIC copy of the keg rows of Benecentrum's price-list PDF
  (https://www.benecentrum.cz/cenik.pdf, `BEER_SHOP.priceListUrl`, linked from the tab)
  in `src/lib/kegCatalog.ts` (15/20/30/50 l, with the list's stock flag; the
  list has no product codes, so `code` is ours from name + size and the
  order summary quotes name + size; printed date in `KEG_CATALOG_PRINTED`;
  refresh by hand when they print a new one). The shop moved from Max
  pivotéka (no Kofola) to Benecentrum before release
  plus the bar ("výčep", one `VYCEP-KOHOUT` item per order whose quantity
  is the number of TAPS people want; a second bar item is refused, more taps
  go onto the first, and ANY participant of the chata may change its taps:
  `kegUpdateAccess` + the hook keep its other fields, only its author, the
  banker and chata admins remove it; the page changes taps one at a time
  through `POST /api/keg-items/taps { item, delta }`, read and written under
  the list lock, so two people's "+" never collapse into one). `barPlan` turns the taps into the cheapest set of
  chillers from `BAR_OPTIONS` (one or two taps, same price today: 3 taps =
  a two-tap and a one-tap bar), and `beerLineCosts` shares that cost among
  bar items by taps; the receipt and the email name the plan ("Výčep se
  dvěma kohouty a výčep s jedním kohoutem"). The shop publishes no rental
  prices, so the bar figures are the banker's rough ones, borrowed from a
  Prague rental's list: 300 Kč per CALENDAR day, capped at 1 000 Kč when
  the bar is picked up on a Friday (the arrival day) and back by Monday
  (≤ 4 days, `tapRental().weekend`). The UI and the email name only
  Benecentrum, never where the figures came from (the banker's call). The
  box offering the bar hides once it is in the order (the receipt shows
  it). The rental days are one per-chata number (`beerTapDays`, else the
  stay's calendar days with arrival and departure included,
  `tapRentalDays`); a closed order snapshots days AND the weekend flag
  (`beerClosedTapDays`/`beerClosedTapWeekend`). `refreshTapItems()` in the
  migrate script merges an open order's old per-person tap rows into one
  (taps summed; an item opt-out survives only for who opted out of every
  merged row), renames it and stores the new price. A CLOSED order holding
  old tap rows would be repriced by the bar plan, so the script stops the
  deploy instead (none existed when this shipped: reopen it or fix it by
  hand). The collection hook
  copies name, size, price, unit and kind from the catalog for every
  writer; an unknown code is refused. The banker (or a chata admin) emails
  themselves the order summary (`POST /api/keg-items/order-summary`,
  builder `src/lib/kegOrderEmail.ts`, Czech tykání, recipients like the
  Rohlík checklist) to forward to the shop or read out on the phone;
  nothing is ever sent to the shop. The summary stamps
  `summarySentAt`/`summaryQuantity` on the items (the "ve shrnutí" marks) and
  `beerSummarySentAt` + `beerSummarySignature` (`orderSignature`) on the
  chata, so a later add, edit OR delete shows "changed since". Quantities
  are whole numbers (validated).
  UI `BeerView.tsx`: filterable price list with the price per litre, the
  "Nákup" receipt with litres, half-litre glasses and litres per head.
  Rules in `src/lib/beer.ts`; tests `tests/int/beer.int.spec.ts` (pure) and
  `kegApi.int.spec.ts` (catalog-only fields, role matrix). Strings in the
  `beer` namespace. Legal: policy v6 (the beer order as data, the summary
  email); no new recipient, no new outbound call.
- Public transport assignment (`publicTransportOptions[].riders`, same
  `{ participant }` array shape as car passengers): Organizace renders a
  "Veřejnou dopravou" block next to the cars (route title, Tam/Zpět badge,
  date + times, rider chips, viewer highlighted) and the "bez auta" note
  skips riders of a "tam" route (a ride BACK doesn't get you there, so the
  Organizace hub still offers cars to them and shows the return as an extra
  line); Informace shows a quiet "Jede: …" line on the route row as a
  nudge. A route's day is its optional `travelDate` ("Den cesty"), else the
  arrival day (tam) or departure day (zpět) — `transportDay()`, used by the
  day label and the calendar link (a return after an extension needs it).
  Helpers `getTransportAssignments`/`transportRiders`/`transportDay` in
  `utils/tripData.ts`.

### Settlement Threshold

**IMPORTANT**: The system uses a **1 Kč threshold** for determining debtor/creditor/settled status. This is intentional to avoid showing small rounding differences to users.

- **Debtor**: `balance < -1` (owes more than 1 Kč)
- **Creditor**: `balance > 1` (owed more than 1 Kč)
- **Settled**: `Math.abs(balance) <= 1` (within 1 Kč of zero)

This threshold must be consistent across:
- Backend: `src/utils/calculateStats.ts` (debtors/creditors filtering)
- Frontend: `src/app/(frontend)/components/SettlementActions.tsx` (isDebtor/isCreditor/isSettled)
- Frontend: `src/app/(frontend)/components/PersonView.tsx` (isSettled, summaryBgClass logic)

Do NOT change this threshold to smaller values like 0.01 - the 1 Kč threshold is intentional.

## Important Implementation Details

### AfterRead Hook Issue (FIXED)

**Problem**: The Chatas collection has an `afterRead` hook that calculates statistics. This hook was causing the admin panel to hang when clicking on the Chatas collection list.

**Root Cause**:
1. The hook runs on EVERY document in list views, causing expensive operations for each row
2. Using `depth: 1` in queries created circular dependencies: `chata` → `expense` → `participant` → `chata` → infinite loop

**Solution** (`src/collections/Chatas/hooks/afterRead.ts`):
1. Added check for `context?.triggerAfterRead === false` to skip on list views
2. Changed all Payload queries to `depth: 0` to prevent circular relationship population
3. Implemented manual name mapping using a `participantMap` for efficient lookups
4. Eliminated the need for separate banker participant fetch

### Access Control

- **Public read access**: All collections have public read for API consumption
- **Write access** (helpers in `src/lib/access.ts` — used by every collection
  and custom endpoint):
  - `superadmin`: full access; sole manager of Chatas create/delete, Users,
    Backgrounds/Icons/Media
  - `admin`: chata-scoped writes via `Users.assignedChatas` (the legacy
    `chatas.assignedUsers` array was removed; the migration copied its rows
    into `users_rels`)
  - the chata's **banker** (whatever their role) records prepayments of that
    chata from the frontend (see Prepayments above)
  - `user` (frontend accounts): no admin panel; the main write exception is
    expense authoring — create expenses in chatas where they own a linked
    participant, update/delete only expenses they authored
    (`Expenses.authoredBy`) or that name one of their participants as the
    payer (`Expenses.payerAccount`), confirm/reject expenses recorded for
    them, and upload expense attachments. Enforced in the Expenses
    beforeChange hook via `src/lib/expenseAuthoring.ts`
  - **Expense read access is public EXCEPT unconfirmed ones**: an expense
    waiting for (or refused) approval is a claim about somebody else's
    money, so `Expenses.access.read` narrows to approved rows for anyone
    but admins, the author and the payer's account
  - **Private expenses are invisible even to chata admins**: both
    `Expenses.access.read` AND `access.update/delete` guard the admin chata
    branch AND the `authoredBy` branch with `isPrivate: { not_equals: true }`
    (a blind PATCH would return the doc; an author relinked out of the
    circle keeps nothing). Superadmin and `payerAccount` keep access; the
    other members read via the slug API only; every non-superadmin write
    (update included) must keep a payer the writer's account owns. Legacy
    NULL rows count as public (drizzle `not_equals` matches NULL)
- **Frontend Finance gating** (`src/lib/financeAccess.ts`, unit-tested):
  the slug API returns a `viewer` + `locked` list; admins of the chata get
  the full participant selector (defaulting to their own linked
  participant), linked users see ONLY their own participant(s), anonymous
  visitors everyone EXCEPT locked participants — accounts that logged in at
  least once (`users.lastLoginAt`). Locked ones stay visible greyed-out with
  a masked-email login hint, so nobody wonders where a name went. UI gating
  only — read APIs stay public

### Auth flows (frontend)

- `/login`: magic link (email → `POST /api/auth/magic-link/request` →
  `GET .../verify`) and OAuth
  (`/api/auth/login?provider=microsoft|google|apple&returnTo=...` — no/unknown
  provider falls back to the first configured one, Microsoft first, so old
  links keep working); sign-out via `GET /api/auth/logout`. Providers share
  one interface (`src/lib/auth/provider.ts`, registry `providers.ts`,
  callback logic `oauthCallback.ts`); callbacks: `/api/auth/callback`
  (Microsoft — original path, Azure registration untouched),
  `/api/auth/callback/google`, `/api/auth/callback/apple`. Apple has no
  static client secret (short-lived ES256 JWT signed with the `.p8` key,
  base64 in `APPLE_PRIVATE_KEY`), uses `response_mode=form_post` (callback
  arrives as cross-site POST ⇒ its state cookies are SameSite=None) and
  refuses http/localhost Return URLs, so Apple exists only on preview and
  prod (env spec `appliesTo: ['prod','preview']`). Buttons are gated per
  provider on `NEXT_PUBLIC_{MICROSOFT,GOOGLE,APPLE}_AUTH_ENABLED`
  (frontend list in `components/oauthProviders.tsx`). Accounts are created in admin
  (participant → "Create account from email...",
  `POST /participants/:id/create-account`) or by the claim flow
  (`POST /api/claim-requests/register` — "Jsem tu poprvé", the magic-link
  click doubles as email verification); nothing is emailed until the
  person requests a login link themselves. A claim intent survives login
  via `?claim=<participantId>` in returnTo (`claimReturnTo`).
- **Return target keeps the HOST, not just the path**: a sign-in usually
  starts on a chata subdomain, but every provider always sends the callback
  to the apex (the `*_REDIRECT_URI`s are fixed in the app registrations), so
  `/api/auth/login` stores `oauth-return-to` as an absolute URL built from
  the request host and the callback redirects there. `safeReturnUrl` in
  `src/lib/auth/session.ts` validates it: only the deployment's own host
  and hosts under `SESSION_COOKIE_DOMAIN` are honoured (exactly the
  session cookie's reach), anything else keeps just the path. Magic-link
  verify redirects to `requestOrigin(headers)` — the same host that built
  the emailed link. Tests in `tests/int/authSession.int.spec.ts`.
- **Sign-out stays put**: `/api/auth/logout` without an explicit `returnTo`
  returns to the Referer (`refererReturnUrl`), so the page re-renders as an
  anonymous visitor instead of dumping people on the homepage — chata pages
  are public, and `FinanceView` already ignores a `?participant=` it may no
  longer open. Stricter than `safeReturnUrl`: an untrusted host is dropped
  whole (its path too), as are `/admin` and `/api` referers.
- **Open-redirect rule**: never hand a user-supplied path to
  `new URL(path, origin)` after only a `startsWith('//')` check. The WHATWG
  parser reads `\` as `/` and strips tabs/newlines, so `/\evil.com` and
  `/<TAB>/evil.com` resolve to `https://evil.com/`. `safeReturnTo` rejects
  those characters and `safeReturnUrl` re-checks `resolved.origin` after
  resolving. Keep both guards if you touch this code.
- Bot protection: Cloudflare Turnstile on the two public POST forms —
  invisible on `/login`, visible in the claim dialog. Gated on
  `NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` (both unset in
  local dev = disabled). Verification in `src/lib/turnstile.ts`. SUPERADMINS never magic-link —
  they get an explanatory email instead and the verify route refuses them
  (`superadmin_oauth`) — superadmins sign in with OAuth only (any provider);
  email+password stays available only while no OAuth provider is
  configured (first-time-setup fallback). Every login stamps
  `users.lastLoginAt` ("active account")
- Email: Resend adapter gated on `RESEND_API_KEY`; ALL sends go through
  `src/lib/email.ts`, which on Vercel PREVIEW deployments redirects mail to
  `EMAIL_PREVIEW_TO` (or only logs it) — real recipients are never contacted
  from previews
- Sessions: `payload-token` cookie, 1 year for `user` / 2 h for admin
  roles, PLUS a rolling refresh: `POST /api/auth/refresh` re-signs the
  cookie for the full duration once the token is 15+ min old (pure rules
  in `src/lib/auth/sessionRefresh.ts`, called throttled from
  `PwaProvider`), so an installed app that gets opened now and then never
  logs out. The 1-year figure is promised in the privacy policy's cookie
  table — change both together. Set `SESSION_COOKIE_DOMAIN=.zicha.travel`
  so one session works across chata subdomains (also required for OAuth
  started on a subdomain)
- Frontend footer (`Footer.tsx` in the frontend layout): site info, version
  from `VERCEL_GIT_COMMIT_SHA` (package version in dev), sign in/out, a help
  link, an admin link and the Čeština/English `LanguageSwitcher`
- The admin panel carries the mirror link back
  (`src/components/admin/BackToSiteLink.tsx`, registered as `afterNavLinks`
  and rendered on the custom login screen too). Its href is the relative
  root on purpose: the admin answers on every host the deployment serves
  (localhost, the preview URL, the apex, a chata subdomain), so `/` lands on
  the public site of the same host. There is no base URL to build an
  absolute link from — `NEXT_PUBLIC_SITE_URL` was removed because the host is
  resolved per request
- Help (`src/app/(frontend)/napoveda/`): static server components, linked
  from the footer. `/napoveda` is the hub (per-audience overview, math,
  glossary); the detail guides are `orientace`, `finance`, `vydaje`,
  `ucet`, `claude`, `prehled` and `sprava`, each walking through the real UI with
  screenshots. Each page is a thin `page.tsx` (localized metadata) that
  renders `content.cs.tsx` or `content.en.tsx` by locale. Shared pieces in
  `ui.tsx` (shell, sections, `Steps`, `Screenshot`, page cards — chrome
  strings locale-keyed, components resolve `getLocale()` themselves) and
  `shots.ts` (screenshot registry with intrinsic sizes and per-locale alt
  texts; the images show the Czech UI and the English pages say so). Single-chata (subdomain) mode would redirect a
  one-segment path to `/`, so `/napoveda` is in the middleware's
  `SITE_PATHS` allowlist next to `/login` (sub-pages have two segments and
  are unaffected). Keep it in sync when the finance/claim/authoring rules
  change
- Help screenshots (`public/napoveda/*.webp`, ~1.7 MB): shot against a
  made-up demo chata, never real data. `pnpm help:seed` creates
  "Ukázková chata" + demo accounts in the LOCAL database and writes
  `scripts/.help-demo.json` (gitignored); `pnpm help:shots` drives
  Playwright (system Chrome) over a running dev server, capturing at 2×
  and converting to WebP with `cwebp`. `SITE=` overrides the dev-server
  port. Admin-panel shots open demo documents directly so no list view
  can leak real chatas
- Overview ("Přehled", `?view=finance-overview`): all participants' summary
  tables on one page for dispute-checking — matrix table (desktop default,
  Σ-kontrola column per row) or cards (mobile default), manual switch
  persisted; open to anonymous visitors by design. Subtle entry link under
  the Finance view; data shaping in `src/lib/financeOverview.ts`
  (unit-tested); `costBreakdown` entries carry `expenseId` for it. See
  `docs/PRD-uzivatele.md`

### Analytics & cookie consent (`docs/PRD-analytika.md`, all phases)

- Everything is gated on `NEXT_PUBLIC_POSTHOG_KEY` (unset ⇒ no banner, no
  footer link, no provider, local dev needs no setup). Real capture ALSO
  requires `NEXT_PUBLIC_VERCEL_ENV === 'production'` — previews and dev log
  every would-be event to the console as `[analytika] …` instead, so the key
  may safely live on previews to test the instrumentation
- `src/lib/analytics.ts` is the ONLY analytics surface: typed event union
  (typo = compile error), `track()`/`trackPageview()`/`reportException()`,
  ambient context (`chata` slug + coarse `role`, set by ChataView), the
  `surface` prop from the viewport, `sanitizeUrl` (strips `participant`,
  `claim`, `token`, `returnTo`), `referrerHost`, and the `scrubProps` PII
  denylist. Pure parts unit-tested in `tests/int/analytics.int.spec.ts`.
  Components never import `posthog-js`
- `AnalyticsProvider.tsx` initialises posthog-js (production only):
  first-party `/ingest` proxy (rewrites in `next.config.mjs`; `ingest`
  excluded from the middleware matcher; `skipTrailingSlashRedirect` needed
  for its POSTs), `cookieless_mode: 'on_reject'` wired to the consent
  cookie via the `zt:consent-changed` event, `autocapture: false`, manual
  `$pageview` on router navigations + `handleViewChange` (history.pushState
  is invisible to the router), `capture_exceptions` + web vitals.
  `posthog.identify()` is never called
- Funnels: expense wizard (`expense_compose_started/step/created/abandoned`),
  login (`login_started/link_requested/completed` — completed rides the
  one-shot `zt_login_evt` cookie set by both auth success redirects), claim
  (`claim_started/submitted/resolved`). `save_failed` on every failed
  frontend write ({operation, status}, never the response body). The slug
  API `viewer` gained `role` for the analytics role property
- `src/app/(frontend)/error.tsx` — error boundary, reports `$exception`
- `src/lib/consent.ts` (pure, unit-tested in `tests/int/consent.int.spec.ts`):
  `zt_consent` cookie — `granted.<ms>` / `denied.<ms>`, 12-month TTL, older
  or malformed values mean "re-ask". Cookie Domain comes from
  `SESSION_COOKIE_DOMAIN` (same reasoning as the session cookie) so one
  decision covers all chata subdomains; NOT HttpOnly (client writes it)
- `ConsentBanner.tsx` — non-modal (no overlay; content stays usable),
  portaled to `body`, bottom sheet on mobile / bottom-left card on desktop,
  equal-prominence Povolit / Jen nezbytné (legal requirement), reopened via
  the `zt:open-consent` window event from `PrivacySettingsLink` (footer
  "Nastavení soukromí" + button on `/soukromi`), current choice marked on
  reopen; `motion-safe:` animation only. Mounted in the frontend layout ⇒
  `/admin` (separate route group) never sees it
- `/soukromi` — static privacy page (reuses `napoveda/ui` shell, which
  gained an optional hub `icon` prop); in the middleware `SITE_PATHS`
  allowlist next to `/napoveda`

### PWA — installable app, offline mode, update hardening

The site installs as an app (manifest + service worker + icons); design
notes live in `src/lib/pwa.ts`, pure parts unit-tested in
`tests/int/pwa.int.spec.ts` and `sessionRefresh.int.spec.ts`.

- **The installed app is always zicha.travel, never a chata subdomain**
  (a subdomain install would rot when the trip ends). The platform binds
  every install to the origin it starts from, so: the apex/preview/
  localhost manifest starts at `/`; a single-chata subdomain still gets a
  manifest (native "Add app" keeps working) but its `start_url` is
  `/app-start`, a bridge route that 307s to the apex derived from
  `SESSION_COOKIE_DOMAIN`. Launching such an install lands on
  zicha.travel with the browser's origin bar visible (out-of-scope
  navigation — the unavoidable cost); installing from the apex itself is
  clean. `/manifest.webmanifest` is a host-aware route handler (single-
  chata detected via the middleware's `x-matched-chata-slug` header);
  preview deployments get the name "zicha.travel (preview)" so the two
  installs are distinguishable. Icons in `public/icons/` are generated by
  `pnpm icons:pwa` (sharp; 192/512 + maskable + apple-touch, committed).
- **Service worker can never go stale — keep all four locks**: /sw.js is
  a route handler serving `src/lib/serviceWorkerSource.ts` with the build
  id baked in (new deploy = new bytes) and `Cache-Control: no-store`;
  registration uses `updateViaCache: 'none'`; `PwaProvider` calls
  `registration.update()` on focus/visibility + hourly; the worker
  `skipWaiting()`s and `clients.claim()`s, and deletes other builds'
  `zt-*` caches on activate. Not registered in dev or unversioned builds.
- **Offline**: allowlist-only caching — navigations and
  `/api/chatas/slug/*` network-first with cached fallback (that slug
  payload is the "important data": Finance/Informace stay readable
  offline), `/_next/static` cache-first, images/fonts/media
  stale-while-revalidate with entry caps; everything else (auth, writes,
  `/api/version`, `/admin`, `/ingest`) untouched. `/offline` (localized,
  noindexed, in the middleware `SITE_PATHS` allowlist with `/app-start`)
  is precached together with its chunks as the last-resort fallback
  (into the static cache, so the purge below can't evict it). Token
  links, `/login` and decide pages are never written to the cache, and
  any request to an auth-changing endpoint (logout, OAuth callbacks,
  magic-link verify, Payload local login) purges the page + data caches
  — cached entries are keyed by URL but personalized per viewer, so a
  switched or signed-out account must never see the previous identity's
  data offline (Codex P1 on PR #33).
- **Long-lived login**: see Auth flows — 1-year `user` sessions + the
  rolling `POST /api/auth/refresh`. The localStorage throttle stamp
  `zt_session_refreshed_at` and the offline cache are disclosed in the
  privacy policy ch. 11 (both locales + both page modules) — keep in sync.
- Footer "Nainstalovat aplikaci" (`InstallAppLink`): where the browser
  fires `beforeinstallprompt` (Chromium) the click triggers the native
  dialog; where WebKit never will (iPhone/iPad in any browser, Safari 17+
  on the Mac) the same link opens `InstallGuideSheet`, a walkthrough of
  Share → "Přidat na plochu" / Soubor → "Přidat do Docku" (strings in
  `common.installGuide`). Which case applies is `manualInstallGuide` in
  `src/lib/pwa.ts` (unit-tested): third-party iOS browsers count only
  from iOS 16.4 (when the share sheet gained the action) and in-app
  browsers never — both get the `ios-safari-needed` variant that starts
  with "open this page in Safari"; the Mac sheet states the macOS Sonoma
  requirement in its note because Safari's frozen `10_15_7` UA can't tell
  Ventura from Sonoma. Nothing renders elsewhere or inside the installed
  app (standalone display mode).

### Relationship Filtering

Collections use `filterOptions` to limit relationship dropdowns:
- Participants filtered by Chata
- Expenses show only participants from the same Chata
- Bedroom occupants filtered by Chata

`filterOptions` only constrain the admin UI. For Expenses and Prepayments
the rule "never span chatas" is ALSO enforced server-side
(`src/utils/chataRefIntegrity.ts`, wired as beforeChange hooks): every
participant/joint-account reference — payer/from, weights, invitations,
privateSettlements — must belong to the document's own chata, whoever
writes it, and a chata move with stale references is refused.

## Compliance & GDPR (docs/legal/)

The legal layer shipped 2026-08-16 (docs/legal/compliance-gaps.md is the
decision record; the controller's decisions 1–13 there BIND future work):

- **Published documents**: privacy policy at `/soukromi`, terms at
  `/podminky` (both per-locale content modules, source of truth is the
  markdown in `docs/legal/` — edit there first, mirror into the pages).
  Footer links both; login + claim registration show accept-notes;
  `/podminky` is in the middleware `SITE_PATHS` allowlist.
  **The sync check goes BOTH ways**: the published pairs are
  `zasady-ochrany-osobnich-udaju.cs.md`/`privacy-policy.en.md` →
  `/soukromi` and `podminky-uziti.cs.md`/`terms-of-use.en.md` →
  `/podminky` (Czech and English content modules of each page). ANY edit
  under `docs/legal/` — including the internal records (zaznamy,
  dpia, runbook…) — must be checked against what the published pair
  promises; when a promise is touched, update the markdown AND both
  locales' page modules in the same PR. Internal-only rules with no
  public promise need no mirror, but say so explicitly in the PR.
- **Privacy at the API** (`src/lib/privacyScrub.ts`,
  `src/utils/participantPrivacy.ts`): non-banker bank fields are served
  only to the owner account, the banker's account and chata admins
  (field-level access on Participants + deep scrub in the slug API — the
  banker's own fields stay public for the anonymous settlement QR).
  Receipts (`expense-attachments`) require authentication. Locked
  participants' balances/breakdowns are withheld server-side from viewers
  outside the trip — anonymous, or signed in with no participant in the
  chata (slug API + Chatas afterRead, rule `lockedNamesHiddenFrom`);
  members and chata admins get them all for the Přehled table (decision
  16); debtors/creditors
  settlement lists stay public BY RECORDED DECISION. Emails never leave
  the server anonymously; GraphQL playground is closed in production.
  Acceptance test: `tests/int/apiPrivacy.int.spec.ts`.
- **Indexing split** (`src/lib/chataSeo.ts`, `app/robots.ts`): only the
  homepage and the chata's canonical Informace render are indexable, and
  the anonymous render of those carries NO participant names (counts
  instead; ArrivalTimeline moves to the noindexed Účastníci tab for
  anonymous viewers). Everything with a `view`/`participant` param is
  noindex,follow.
- **Retention** (`src/utils/retention.ts`, cron `GET /api/retention`,
  daily via vercel.json + CRON_SECRET): 12 months after the chata's
  explicit sidebar "Vyúčtováno dne" (`settledAt`) the job clears bank
  fields and deletes receipts; dormant `user` accounts go after 2 years
  (admin roles only reported); decided claims after 12 months. Deleting
  a user cleans all references (`src/utils/userCleanup.ts`).
- **Rights machinery** (`src/utils/participantRights.ts`): participant
  form buttons export a per-person JSON bundle (equal-split expenses
  included — they carry no weight rows; the planning vote, suggested
  places and the account's unconfirmed votes too) and anonymize in place (identity
  out, arithmetic intact). Anonymizing also DELETES the linked account,
  since that is where the email lives; it is kept, and the admin told so,
  only when the account owns participants on other trips or is an admin
  account. User deletion cleans references in a **beforeDelete** hook
  (`src/utils/userCleanup.ts`) — `claim_requests.user_id` is NOT NULL, so
  an afterDelete pass would never run. Received requests are logged in the
  `data-requests` collection (System group).
- **Art. 14 notice**: the participant form's "Dejte vědět, že tu je" box
  (Art14NoticeBox) gives admins a copyable Czech message; it must never
  promise more than decision 6 allows.
- **Rate limits** (`src/lib/rateLimit.ts`): magic-link request (per IP +
  per address + DB-backed resend cooldown), claim registration, both
  decide endpoints. Accounts are adults-only: checkbox at claim
  registration (enforced server-side) + note in the admin create flow.
- **Self-hosted assets**: background URLs are fetched-and-stored on save
  (`src/utils/selfHostImage.ts`; one-off `pnpm backgrounds:selfhost` for
  legacy rows); admin fonts live in `public/fonts`. Security headers +
  CSP in next.config.mjs — a new outbound endpoint means updating the
  CSP AND `docs/legal/inventar-odchozich-volani.md` AND the policy's
  recipient table in the same PR.
- **Dev copies**: `pnpm migrate-from-prod` anonymizes by default;
  `--keep-real-data` only for debugging that needs it (rule recorded in
  `docs/legal/zaznamy-o-zpracovani.md`).
- **Operational checklist** (Supabase region/backups/bucket-private, DPA
  ticks, cron secret): `docs/legal/runbook.md`.

## Internationalization (i18n)

The frontend and admin are bilingual **Czech + English** (next-intl on the
frontend, Payload i18n in the admin). Czech is the home language and the
fallback.

- **No locale URL segment** — the hostname middleware and `/[chataSlug]`
  own the URL space, so the locale lives in the `NEXT_LOCALE` cookie
  (`Domain` from `SESSION_COOKIE_DOMAIN`, same reasoning as the session and
  consent cookies; set via `POST /api/locale`). First visit negotiates from
  `Accept-Language` (`sk` maps to `cs`; nothing matched = `cs`). Pure logic
  in `src/i18n/config.ts` (unit-tested in `tests/int/i18n.int.spec.ts`);
  request wiring in `src/i18n/request.ts` (registered via
  `createNextIntlPlugin` in next.config.mjs). The footer
  `LanguageSwitcher` posts the choice and calls `router.refresh()`.
- **Catalogs**: `messages/{cs,en}/<namespace>.json`, one file per area
  (common, chata, finance, composer, trip, auth), merged in
  `src/i18n/request.ts` — a new namespace must be added to its NAMESPACES
  list and exist for BOTH locales. ICU plurals throughout (`one/few/other`
  for Czech). Client components use `useTranslations`/`useLocale`, server
  components `getTranslations`/`getLocale`.
- **Prose pages** (help `/napoveda/*`, privacy `/soukromi`): NOT in
  catalogs — each page is a thin `page.tsx` rendering per-locale
  `content.cs.tsx` / `content.en.tsx` modules. Screenshots stay Czech; the
  English pages carry a note saying so. `napoveda/ui.tsx` shell strings and
  `shots.ts` alt texts are locale-keyed.
- **Czech grammar stays first-class**: `src/lib/czechNames.ts` is
  locale-aware (`accusativeName`/`vocativeName`/`akuzativByName` return the
  plain name for `en`); `src/lib/chataSelection.ts` keeps hand-built
  genitive month/weekday tables for Czech and mirrors them with English
  tables (Intl can't produce the shared-year/month range elision); ICU
  handles the 1 / 2–4 / 5+ plural forms.
- **Currency stays CZK in both languages** — `src/lib/formatCurrency.ts`
  helpers take an optional trailing `locale` ('cs' → "1 200 Kč",
  'en' → "CZK 1,200"); the default keeps old call sites Czech.
- **Admin**: `payload.config.ts` registers `i18n` with en+cs; every
  collection label/description/option label is an `{ en, cs }` object
  (labels only — option `value`s and field names NEVER change). Custom
  admin components use `useTranslation` with the `zicha:` custom resources
  from `src/i18n/adminTranslations.ts`; user-visible `validate()` strings go
  through `pickValidationMessage(req, en, cs)` there. Admin Czech uses
  formal vykání (matches Payload's chrome); the frontend tyká.
- **Czech formality (tykání/vykání) — binding rule**: ALL client-facing
  Czech texts in the frontend use informal **tykání** — UI strings,
  validation messages shown on the frontend, AND email notifications sent
  to participants/users (magic-link, claim outcome, "Sedí to?" approval
  emails, payment reminders, any future ones). ALL Czech texts in the
  backend (admin panel: labels, descriptions, admin validation messages,
  custom admin components) use formal **vykání**, matching Payload's own
  chrome. When a text serves both audiences, the recipient decides:
  written for a frontend account or participant → tykání; written for an
  admin working in the admin panel → vykání.
- **Humanizer gate — binding rule**: EVERY client-facing text — frontend
  or backend/admin, Czech or English, UI strings, validation messages,
  emails, help/prose pages — must go through the `/humanizer` skill before
  it lands. Consult `/humanizer` FIRST, then write or edit the text to its
  conventions. Refuse to add or edit any client-facing copy without having
  consulted it in that session.
- **Emails**: magic-link emails are bilingual
  (`src/lib/auth/magicLinkEmails.ts`), using the locale of the request that
  asked for the link; claim emails (`src/utils/claimRequests.ts`) stay
  Czech-only by design (their audience is the Czech admin circle).
- **Editorial rules**: frontend UI strings avoid em dashes in BOTH
  languages — replace with a period, comma or the `·` separator (admin
  descriptions still use the dash style); English follows natural
  idiomatic phrasing (the /humanizer conventions); "chata" stays
  untranslated in English (plural "chatas"); domain terms are fixed —
  banker, Advance (záloha), Top-up (doplatek), Overpayment returned
  (vratka), fair share, Expense journal.

## Styling Guidelines

This project uses **Tailwind CSS v4** with a CSS-first configuration. Prefer Tailwind for all styling.

### Principles

1. **Use Tailwind classes** for all static styling (layout, spacing, colors, typography)
2. **For dynamic values** (from props), use CSS variables pattern:
   ```tsx
   style={{ '--color': value } as React.CSSProperties}
   className="text-[var(--color)]"
   ```
3. **Keep in CSS file** (`src/app/(frontend)/styles.css`) only:
   - Multi-component reusable classes (used in 2+ files)
   - Complex CSS Grid with `auto-fit`/`minmax`
   - Pseudo-elements (::before, ::after)
   - Custom animations with specific timing functions
   - Pseudo-class styling for scrollbars

### Theme Configuration

Custom theme values are defined in `styles.css` using `@theme`:
- Colors: `--color-primary`, `--color-primary-dark`, `--color-primary-light`
- Fonts: `--font-serif`, `--font-sans`
- Radii: `--radius-glass`, `--radius-glass-lg`

### Custom Utilities

Available in `@layer utilities`:
- `.animate-slideDown` - Slide down animation
- `.max-w-app` - Max width container (1100px)
- `.text-shadow-heading`, `.text-shadow-subheading` - Text shadows for headers

## Linting — binding rules

ESLint 9 flat config in `eslint.config.mjs` (Next core-web-vitals +
TypeScript presets, a few rules deliberately off with the reason commented
in the config). `pnpm lint` runs `eslint --max-warnings 0 .` and is part of
the pipeline: `vercel-build` runs it before the migration + build (a lint
problem fails the PR's own preview deployment), and `pnpm test` runs it
first too.

- **Zero warnings, zero errors — always.** `--max-warnings 0` means a
  warning IS a failure. No lint problem may be left in the tree, even in
  code untouched by the current change: whoever's change turns the light
  red fixes it, never ships around it.
- **No suppression comments.** `eslint-disable`, `eslint-disable-next-line`
  and `@ts-ignore`-style escapes are highly unwelcome. Fix the code, not
  the report. If a rule genuinely misfires for a whole legitimate pattern,
  the honest move is changing or removing the rule in `eslint.config.mjs`
  (with a comment saying why) — discuss it with the user first; never a
  one-off suppression. The handful of pre-existing
  `react-hooks/exhaustive-deps` disables (intentional mount-only effects)
  are grandfathered, not a precedent.
- **Rule changes are config changes**: keep the "either enforced or absent"
  shape — no downgrading a rule to `warn` to park violations.

## Environment configuration

Config is **generated from committed templates**, never copied between
machines. Full guide in `docs/ENVIRONMENT.md`.

- `scripts/env-spec.mjs` is the single source of truth: every variable the
  code reads, whether it is required, format checks, and all-or-nothing
  groups (Azure OAuth, Turnstile, S3 — half-configuring any of them fails at
  runtime in a much less obvious place). Plain `.mjs`, not `src/lib/*.ts`,
  because `pnpm env:check` must run under bare Node in the Vercel build
  before anything is compiled; `scripts/env-spec.d.mts` types it for the test
- `.env.tpl` → `.env` (local) and `.env.prod.tpl` → `.env.prod` (production
  reference) via `pnpm env:pull` / `env:pull:prod`, which run `op inject`
  against 1Password vault `Development`, items `zicha-travel-dev`,
  `zicha-travel-preview` and `zicha-travel-prod` (the preview item mirrors
  prod except for mail, cookies, the OAuth callback, Turnstile's test widget
  and its own `CRON_SECRET`). The vault is SHARED by every project on the machine —
  it is an access boundary, not a namespace, so the ITEM carries the project
  and the environment (`<repo>-dev` / `<repo>-prod`). Only real secrets are
  `op://` refs; everything else is a literal so a template diff shows actual
  config changes. Both generated files are gitignored
- `op inject` resolves EVERY `op://` in the file, comments included — so a
  commented-out reference breaks the pull. Comments name paths without the
  scheme (`Development/zicha-travel-dev/FOO`)
- **Adding a variable**: spec + both templates in the same commit
  (`tests/int/env.int.spec.ts` fails until all three agree, which is what
  stops an agent adding one to code alone), then the value into 1Password and
  Vercel by hand. `pnpm env:check` in `vercel-build` fails the PR's own
  preview deployment when the Vercel side is forgotten
- `NEXT_PUBLIC_SITE_URL` was removed — nothing read it; multi-domain routing
  resolves the host from the database. Platform vars (`VERCEL_*`, `NODE_ENV`,
  …) and one-off script flags (`SITE`, `EMIT_ONLY`, `SEED_SALT`, …) are
  deliberately absent from the templates, and a test enforces that

## Database

Using PostgreSQL with `@payloadcms/db-postgres` adapter.

### Production
- **Supabase PostgreSQL** (v17), pooled connection, set in Vercel
- **Row-Level Security is ON for every table in `public`** (no policies):
  Supabase's auto-generated Data API (PostgREST) would otherwise let anyone
  with the anon key read/write all tables, bypassing Payload's access
  control entirely — the app only ever talks to Postgres over
  `DATABASE_URI`, never through that API. Enforced idempotently on every
  deploy by `enableRowLevelSecurity()` in `scripts/db-post-migrate.mjs`
  (runs right after `payload migrate`, so tables a deploy creates are
  covered by that same deploy). Payload is unaffected
  because it connects as the table owner and owners bypass RLS (never add
  FORCE ROW LEVEL SECURITY). Belt and braces: the Data API can also be
  disabled outright in the Supabase dashboard (Settings → API) — nothing
  in this project uses it. It IS disabled (no exposed schemas) on both
  projects, and `anon`/`authenticated` hold no grants in `public`
- **The app connects as `zicha_travel_app`**, not `postgres`: it owns every
  table, sequence, enum and function in `public` (so Payload and the
  build-time migration can run DDL, and owner-bypass keeps RLS out of the
  way) but has no CREATEROLE/BYPASSRLS and no access to the `auth`,
  `storage` or `vault` schemas. `postgres` stays for the dashboard and
  admin work (1Password `POSTGRES_ADMIN_PASSWORD`). Tables the app creates
  get no default grants to the Data API roles
- **TLS is enforced and verified.** Both projects refuse non-SSL
  connections. Supabase signs its certificates with its own root CA, so
  every pg client goes through `pgSslFor()` in `src/lib/db-ssl.mjs`, which
  pins that CA (`rejectUnauthorized`, hostname checked). Never put
  `ssl`/`sslmode`/`uselibpqcompat` in `DATABASE_URI`: pg lets them override the
  pinned CA, and `env-spec.mjs` + `pgSslFor` refuse them
- **Previews have their own Supabase project** (`zicha-travel-preview`,
  same org and region), with its own database, private bucket, S3 keys and
  `PAYLOAD_SECRET`. A PR's build migration runs against it, never against
  production. It was seeded from production and anonymized with the same
  SQL as `pnpm migrate-from-prod`; receipts and Rohlík tokens were not
  copied
- **Backups**: the free plan has none, so a Synology NAS task dumps the
  `public` schema of both projects and copies their storage buckets every
  night, keeping 30 days (`docs/legal/bezpecnost-a-incidenty.md`)

### Schema migrations

Schema changes are **Payload migrations** in `src/migrations`
(`@payloadcms/db-postgres`, drizzle under the hood). Until 2026-11 the schema
lived in a hand-maintained DDL block in `scripts/migrate-payer-polymorphic.mjs`;
`20261101_114140_baseline` reproduces that schema exactly (verified against
production) and was marked as applied on production and preview without
running.

- **Workflow**: change a collection → `pnpm dev` pushes it to the LOCAL
  database as before → before the PR, `pnpm migrate:create <name>` writes
  `src/migrations/<timestamp>_<name>.ts` (+ a `.json` snapshot) by diffing
  the collections against the last snapshot, NOT against a database. Review
  the SQL (it asks about renames; enum changes may need hand edits) and
  commit it with the collection change. `src/migrations` is excluded from
  ESLint as generated code, so the template stays as generated. The PR's preview build applies it to the
  preview project; merging applies it to production.
- **Always generate through `pnpm migrate:create`**: it forces the S3
  variables on, because the storage plugin adds `prefix` columns and
  production runs with S3. A bare `payload migrate:create` with your local
  `.env` (S3 off) would generate a migration that drops them.
- **Never run `pnpm migrate` against your local dev database**: it is
  managed by the dev push, and Payload refuses to mix the two. Production
  and preview get migrations only from the Vercel build.
- **`20261101_114141_production_alignment`** (hand-written, idempotent)
  keeps what Payload's config can't express: ON DELETE CASCADE on the
  NOT NULL references `claim_requests.user_id`/`participant_id` and
  `trip_votes.participant_id` (Payload's SET NULL would make those deletes
  fail), and the unique indexes `trip_votes_participant_uq`,
  `pending_votes_user_chata_pending_uq` and
  `expenses_private_settlements_parent_participant_uq`. The snapshot
  doesn't know them, so generated migrations leave them alone; if one ever
  recreates those foreign keys or drops those indexes, re-assert them in
  that migration.
- **Every-deploy upkeep** that is not a schema change lives in
  `scripts/db-post-migrate.mjs` (RLS on every table, the expense
  approval/payer-account repair, the bar-row refresh) and runs after
  `pnpm migrate` in `vercel-build`.
- The Payload CLI needs tsx ≥ 4.23 for `migrate:create` (4.22 breaks on
  `node:crypto` when it loads drizzle-kit); `pnpm-workspace.yaml` overrides it.

### Local Development
- **Docker Compose PostgreSQL 16** on port 5433
- `DATABASE_URI` in `.env` is a LITERAL pointing at that container — the
  default must never be able to reach production. (It used to be the other
  way round: `.env` held the prod URI and only `.env.local` shadowing it kept
  dev off prod.)
- Data can be synced from production using `pnpm migrate-from-prod`, which
  resolves the prod URI from 1Password at run time instead of from `.env`

## Deployment

Production runs on **Vercel** (GitHub integration, deploys `main`;
previews per PR).

- Domains: `zicha.travel` plus a **wildcard** `*.zicha.travel` on the
  Vercel project, so a new chata subdomain needs **no** DNS or Vercel
  work — add it to the chata's `domains[]` and the Host-header middleware
  routes it.
- Database: Supabase PostgreSQL via the **pooled** connection
  (`...pooler.supabase.com:6543`) — required for serverless. Production
  and previews use different Supabase projects (see Database).
- Functions run in `cdg1` (Paris), next to the Supabase projects in
  `eu-west-3`.
- Media: **Supabase Storage** (S3-compatible) through `@payloadcms/storage-s3`,
  gated on `S3_ENDPOINT`; local dev without it falls back to disk.
- The `vercel-build` script runs `check-env.mjs` first (fails the build on a
  missing or half-configured variable), then lint, then `pnpm migrate`
  (pending Payload migrations) and `scripts/db-post-migrate.mjs`, then
  `next build`, against that deployment's own `DATABASE_URI` (prod or
  preview). A PR's migration therefore runs on the preview project first.
- **Post-deploy refresh hint**: every build bakes a deterministic build id
  (git commit via `VERCEL_GIT_COMMIT_SHA`, `computeBuildId()` in
  next.config.mjs) into the client bundle AND the server; long-lived tabs
  compare theirs against `GET /api/version` (public, no-store) on
  focus/visibility + a 5-min interval and show a toast asking to refresh
  when a newer build is live (`UpdateHint.tsx` in the frontend layout,
  strings in `common.updateHint`). Dismiss is per server build; builds
  without a commit fall back to `'unversioned'`, which disables the hint.

## Development Commands

```bash
# Environment (1Password -> .env). See docs/ENVIRONMENT.md
pnpm env:pull         # Regenerate .env from .env.tpl
pnpm env:pull:prod    # Write .env.prod from .env.prod.tpl (live prod secrets)
pnpm env:check        # Validate against scripts/env-spec.mjs

# Local development (auto-starts/stops Docker PostgreSQL)
pnpm dev              # Start PostgreSQL + Next.js dev server (DB stops on Ctrl+C)
pnpm db               # Start only PostgreSQL in background
pnpm db:stop          # Stop PostgreSQL

# Sync data from production
pnpm migrate-from-prod  # Copy database from production Supabase

# Schema migrations (see "Schema migrations"). Needs the local DB running.
pnpm migrate:create <name>  # Generate a migration from collection changes
pnpm migrate:status         # Which migrations a database has applied

# Other commands
pnpm build            # Build for production
pnpm generate:types   # Generate TypeScript types from collections
```

**Note:** If you run `pnpm db` first and then `pnpm dev`, the dev script will detect the existing PostgreSQL container and leave it running when you Ctrl+C.

## Known Considerations

1. **Performance**: The afterRead hook fetches all participants, expenses, and prepayments. For very large trips (>1000 items), consider pagination or caching.

2. **Unique Constraints**: Payload 3.x doesn't support compound unique indexes in config. The unique constraint on `chata+participant name` is documented but not enforced at the database level.

3. **Banker Field**: The banker is an optional relationship to Participants,
   so a new Chata is created without one. All participant dropdowns on the
   Chata form (banker, bedroom occupants, car driver/passengers) filter to
   the chata's own participants and show NONE while the chata is unsaved
   (`filterOptions` returns `false` without `data.id`) — never other chatas'
   participants. Flow: save the chata → add participants (e.g. "Prefill
   participants") → pick the banker. Nothing else on the create form is
   required, so that order is actually walkable.

   **The banker's bank account lives on the participant**, not on the chata.
   The chata used to carry its own required `bankerAccountNumber`/`bankerIban`
   (a leftover from the JSON-config import) — which deadlocked create: the
   banker can only be picked after the first save, but the form refused to
   save without their account. Both columns are gone; `PersonView` and
   `/api/chatas/:id/full` read `banker.accountNumber` / `banker.iban`.
   `BankerAccountSummary` (afterInput on the banker field) echoes the
   resolved account read-only and links to the participant when it's missing.

4. **Partial banking info**: `resolveBankAccount` in
   `src/utils/czechBankAccount.ts` derives the missing half of an
   account-number/IBAN pair. The frontend (PersonView banker box,
   SettlementActions creditor cards) uses it so a participant who filled
   only an IBAN still gets a QR code and both manual-entry rows.

## Future Enhancements

- Add API endpoints for external consumption (`src/app/(payload)/api/`)
- Implement domain-based auto-selection
- Add expense splitting script
- QR code generation for payment requests
- Email notifications for payment reminders
