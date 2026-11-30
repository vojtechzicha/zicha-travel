# What must change before the legal documents are true

**Status:** IMPLEMENTED 2026-08-16 — every blocker below landed, the four
documents are re-edited to the round-two decisions, published at
`/soukromi` and `/podminky` (effective 2026-08-16), and the paperwork
lives in this directory (`zaznamy-o-zpracovani.md`, `balancni-test.md`,
`bezpecnost-a-incidenty.md`, `zpracovatele-a-predavani.md`, `dpia.md`,
`inventar-odchozich-volani.md`, `runbook.md`). The items only a human
with dashboard access can finish (Supabase region/backups/bucket, DPA
checkboxes, one-off `pnpm backgrounds:selfhost` run) are collected as
the checklist at the top of `runbook.md`. This file stays as the record
of what was decided and why.
**Date:** 2026-08-16
**Relates to:** the privacy policy and terms of use in `docs/legal/` (the
original GDPR findings draft was retired once its decisions were recorded
here)

The privacy policy and terms of use in this directory are written for the
product as it should be, not as it is. Several statements in them are false
against the current code. This document lists every such statement, the code
reality behind it, and what has to change. Items are split into blockers
(the documents lie until these are fixed), security work the policy's
Art. 32 wording depends on, paperwork with no code component, and recorded
decisions.

Publishing the documents before the blockers land would be worse than
having no documents: a privacy notice that misdescribes the processing is
itself a GDPR violation and destroys the trust the notice is supposed to
build.

## Decisions recorded

These were the open decisions of the original GDPR findings. The controller
has decided:

1. Vojtěch Zicha is the sole controller. Chata admins act under his
   instructions; the terms of use (section 6) bind them to that. No joint
   controllership, no Art. 26 arrangement.
2. No AI is used in the product and none is planned. The policy states this
   (section 15); adding any AI feature reopens the statement.
3. The service stays free, private and invite-only. The terms carry no
   consumer-purchase machinery beyond the statutory minimum.
4. Retention: trip records stay as the group's archive while the service
   runs; bank details and receipts go 12 months after settlement; accounts
   go after 2 years without a login; claim requests go 12 months after the
   decision; raw analytics events already expire at 12 months.
5. Anonymous per-chata readability stays, as the product's deliberate
   character, with compensating controls (blockers 1 and 3 below, plus the
   existing locked-participants rule).

The controller reviewed the product-impact analysis on 2026-08-16 and
decided further:

6. Most participants will never sign in, so the finance view stays
   anonymous-readable as it is today, names, balances, settlement and the
   payment QR included. What hides behind sign-in: receipts, the data of
   people who do have an account (the existing locked-participants rule,
   enforced server-side instead of only in the UI), and every bank field
   except the banker's. Investigation showed the only screen that renders
   a non-banker participant's account is the banker's own refund view, so
   those fields narrow to the owner, the banker and chata admins with no
   loss to the anonymous flow; only the banker's account stays public,
   because the anonymous QR settlement needs it. Creating an account is
   thereby the opt-out: signing in once is what hides your finance
   details (balance, breakdown, bank fields); the name itself stays with
   the trip either way. Blocker 1 is rescoped accordingly, and the
   policy describes this reality instead of a wall that does not exist.
7. Search engines: the homepage chata list and the chata page's default
   Informace render are indexable; to make that safe the indexable render
   carries no participant names (counts instead; names stay one click
   away on the other views). Organizace, Účastníci, Finance and Přehled
   stay anonymous-readable but carry noindex. Blocker 3 is rescoped
   accordingly.
8. Retention stands as decided (decision 4), with an explicit admin "mark
   settled" action starting the 12-month clock, not an automatic guess.
9. Admins keep the paste-any-URL background convenience, but the server
   fetches the image on save and stores a copy in the site's own storage,
   so no visitor request ever reaches the external host. Blocker 10 is
   rescoped accordingly.
10. Paylibo stays for now. A previous attempt at generating the payment
    QR locally produced codes that did not work, while Paylibo always
    has. The replacement is deferred to its own project, and until it
    lands the policy's recipient table must name Paylibo. Blocker 2 is
    rescoped to disclosure.
11. Editorial: legal text stays as short as validity allows, and all
    user-facing wording follows the humanizer conventions before it
    ships.
12. The "kdo přijede kdy" section stays on Informace for signed-in
    viewers exactly as today; only the anonymous (and thus indexable)
    render drops it, along with the other names. The section additionally
    renders on the Účastníci tab, which is noindexed and already shows
    names to anonymous viewers, so it stays reachable without sign-in and
    nothing new leaks.
13. The banker is expected to hold an account: seeing creditor accounts
    for refunds requires the banker (or an admin) to sign in, and the
    admin panel nudges toward the existing "Create account from email"
    flow when a banker without a linked account is picked.
14. (2026-08-27) Private expenses ("soukromý výdaj",
    docs/PRD-soukromy-vydaj.md) narrow visibility below the chata-admin
    level for the first time: a private expense is served only to its
    payer, the participants in its split and superadmins — chata admins
    and a non-member banker are deliberately excluded, because the
    surprise target could be either of them. The superadmin retains
    access as the operator. Two policy-visible consequences, both
    published in section 6 (version 3): private expenses join the "never
    visible without signing in" list, and the payer's bank details are
    shown to the members of the split (the QR settlement needs them;
    creating the private expense is the payer's consent). Receipts are
    forbidden on private expenses until per-file access control exists —
    attachment files are readable by any signed-in account and public by
    bucket URL, which would contradict the promise.

15. (2026-11-14) The Claude connector ("Propojení s Claude", remote MCP
    server at `/api/mcp`, docs/MCP.md) is open to every account and acts as
    that account with exactly its web rights: the tools call the same REST
    endpoints and slug API in-process, signed in as the account, so every
    access rule, privacy scrub and write hook applies unchanged. The
    controller treats Anthropic as the USER's own choice of tool, not as
    our processor or recipient: the user connects it, Anthropic acts for
    the user under the user's terms, and our server only answers the
    requests Claude sends with the user's token. Consequences: no
    Anthropic row in the processor table, no DPA; the policy (version 7)
    says plainly that what Claude reads goes to Anthropic, including other
    participants' names and amounts the user can see, and advises
    read-only access for questions. Decision 2 is amended, not reversed:
    the service itself runs no AI and decides nothing automatically. The
    connection, its hashed tokens and a 12-month change log are new
    stored data (sections 3, 4, 9); refreshing a connector token counts
    as account activity for the 2-year dormant-account rule.
16. (2026-11-30) The locked-participants rule (decision 6) withholds a
    locked participant's balance and breakdown from viewers OUTSIDE the
    trip only: anonymous visitors and accounts with no participant in
    that chata. A signed-in member of the chata (an account owning a
    participant there) gets every participant's figures, so the Přehled
    table does its job of letting the group check that nobody pays for
    somebody else. Until now the server also withheld them from members,
    which was stricter than decision 6 and the policy ("se nepřihlášeným
    nezobrazuje") and left a member's Přehled showing only themselves.
    Scoping to members, not every signed-in account, is the narrower
    reading of "hides behind sign-in". The Finance view's participant
    selector is unchanged (members open only their own). The published
    policy already promises exactly this, so neither the markdown nor the
    /soukromi modules change; the Art. 14 message and the help callout no
    longer say "only you".

## Blockers: the documents are false until these are fixed

Each item names the claim it unblocks. Order follows risk, matching PRD
§14.

### 1. Hide receipts, emails, account-holders' data and non-banker bank fields

Policy claim (section 6): "Without signing in, a visitor cannot see:
anyone's bank details, receipts, email addresses." Decision 6 adjusts the
claim: the section must be rewritten to promise what the product actually
hides (receipts, emails, the details of participants with an active
account, and every bank field except the banker's), and to say openly
that names, balances and the banker's payment details are visible to
anyone with the link.

Reality: `participants` (`src/collections/Participants.ts`), `expenses`,
`prepayments`, `joint-accounts` and `expense-attachments`
(`src/collections/ExpenseAttachments.ts`) are all `read: () => true`.
Account numbers and IBANs are served to anyone, receipt files are public by
bucket URL, and the chata slug route returns raw participant documents
regardless of viewer. GraphQL serves the same data with introspection on,
and the playground is routable in production. The finance gating in
`src/lib/financeAccess.ts` is UI-only, as CLAUDE.md says outright.

Work (rescoped by decision 6). The anonymous experience keeps names,
balances, the settlement view and the payment QR; the QR only ever
encodes the banker's account, so nothing there changes. What must
actually hide, and hide at the API, not only in the UI:

- receipts: `expense-attachments` requires authentication, with
  non-guessable or signed URLs on the bucket,
- email addresses: never served to anonymous callers anywhere (REST,
  GraphQL, the slug API),
- bank fields of everyone but the banker: served only to the owner
  account, the banker's account and chata admins. The single screen that
  uses them is the banker's refund view (the creditor cards in
  `SettlementActions`), so this costs the anonymous flow nothing. The
  one behavioural change, accepted as decision 13: a banker with no
  account, who today opens their own view anonymously to send refunds,
  must sign in (or ask a chata admin) to see creditor accounts. The
  banker card shows a hint saying so, and the admin banker field nudges
  toward "Create account from email" when the picked banker has no
  linked account,
- account holders: the locked-participants rule enforced server-side. A
  participant whose account has signed in at least once has their
  balance and breakdown withheld from anonymous API responses, exactly
  as the UI already pretends,
- plumbing that makes the above hold: a shaped response from the slug API
  instead of raw documents, the same rules applied to GraphQL, and the
  playground closed in production.

The policy's section 6 then says plainly: without signing in, a visitor
with the link sees the trip, its participants, their balances and the
banker's payment details; other participants' bank details, receipts and
email addresses are never public, and a participant with an active
account has their balances hidden until they sign in. The Art. 14 notice
(blocker 8) tells every participant that signing in once is how they
hide their finance details.

Acceptance test per PRD §3.3: an unauthenticated request to any API route
or GraphQL query returns no receipt, no email, no bank field of anyone
but the chata's banker, and no balance or breakdown belonging to a locked
participant; the test fails if a future field re-exposes them.

### 2. Disclose Paylibo in the recipient table (replacement deferred)

Policy claim: Paylibo is absent from the recipient table (section 7).

Reality: `src/app/(frontend)/components/QRPayment.tsx` renders an `<img>`
whose URL sends the creditor's bank account, amount and payment message to
`api.paylibo.com`, along with the viewer's IP, on every settlement view.

Work (rescoped by decision 10): keep Paylibo and make the documents true
the other way round: add a Paylibo row to the recipient table (receives
the recipient's account number, amount and payment message, plus each
viewer's IP address and user agent) before publication. Because the
settlement view stays anonymous-readable (decision 6), the row covers
anonymous visitors' IPs too. Generating the SPD-format QR locally stays
on the roadmap as its own project; when a working local generator lands,
the row comes out again.

### 3. Index the homepage and a name-free Informace, noindex the rest

Policy claim (section 6): "we mark them so that search engines do not index
them."

Reality: no `robots.txt`, no `noindex` header or meta tag anywhere; chata
pages and the finance overview are crawlable, and the wildcard
`*.zicha.travel` routing means new subdomains appear without a deploy.

Work (rescoped by decisions 7 and 12): the homepage chata list and the
chata page's default Informace render are deliberately indexable; to make
that safe, the indexable render carries no participant names (counts and
anonymous phrasing instead; names stay one click away on the noindexed
views, and signed-in viewers see them everywhere). The "kdo přijede kdy"
arrival groups stay on Informace for signed-in viewers, leave the
anonymous render, and additionally appear on the Účastníci tab so they
remain reachable without sign-in. Organizace, Účastníci,
Finance and Přehled remain anonymous-readable but carry noindex; they are
query-param views of the chata route, so the noindex metadata has to key
off the view rather than the path. Ship a `robots.txt`, apply the headers
on every host, and rewrite the policy sentence to describe this split
instead of blanket noindex. Verify on a chata subdomain, not just the
apex.

### 4. Stop logging email addresses

Policy claim (section 14): "We do not write personal data into application
logs."

Reality: `src/app/(payload)/api/auth/magic-link/request/route.ts` logs the
submitted email address, including addresses with no account;
`src/utils/claimRequests.ts` logs the admin's email when a claim
notification fails to send; `src/lib/email.ts` logs the recipient and
subject on preview deployments without `EMAIL_PREVIEW_TO`; and
`src/middleware.ts` logs hostnames and lookups on every request.

Work: drop the emails from all of these log lines (log a hash or nothing),
audit every remaining `payload.logger` and `console` call in the repository
for personal data, review the middleware logging, and make debug logging
opt-in in production. Going forward, no identifier belongs in a log line
without a stated reason.

### 5. Build the retention jobs

Policy claim (section 9): the whole retention table, with concrete periods.

Reality: nothing is ever deleted. No job clears bank details or receipts
after settlement, dormant accounts live forever, claim rejection reasons
are permanent, and Payload's internal tables grow without bound.

Work: a scheduled job (the existing `CRON_SECRET` cron pattern fits) that
clears participants' bank fields and deletes receipt files 12 months after
a chata's settlement, deletes accounts with `lastLoginAt` (or creation)
older than 2 years including their relations, and deletes decided claim
requests after 12 months. Per decision 8, "settled" is an explicit admin
action ("mark settled" on the chata) that starts the 12-month clock; do
not guess it from balances.
Add housekeeping for `payload-locked-documents`, `payload-preferences` and
`payload-kv`.

### 6. Build the rights machinery

Policy claim (section 10): any data subject, with or without an account,
gets access, a copy, rectification, erasure or restriction within a month;
erasure anonymizes while keeping the arithmetic.

Reality: none of it exists. Deleting a user cascades nowhere
(`participants.account`, `expenses.authoredBy`, claim requests keep
pointing at the deleted row), there is no way to erase or anonymize a
participant who never had an account, and an access request means
hand-written SQL across every collection.

Work, sized for a single part-time operator, admin-panel buttons are
enough:

- an export action that produces one person's complete bundle
  (participant rows, shares, invitations, prepayments, joint-account
  membership, authored expenses, account, claim requests) without leaking
  other people's data,
- an anonymize action that replaces name and declension forms with a
  placeholder, clears email, bank fields, `hasPet` and assignments, keeps
  amounts and shares so settled trips still add up, and detaches the
  account,
- deletion of a user account that cleans up or nulls every reference,
- a small log of requests received and how they were handled (the policy's
  one-month promise needs evidence).

### 7. Publish and wire up the documents

Claims: the policy says it is "linked in the footer of every page"; the
terms say you accept them by creating an account.

Reality: `/soukromi` covers analytics only; there is no terms page; nothing
at account creation, claim registration or magic-link request points at
either document.

Work: replace the `/soukromi` content with the privacy policy (per-locale
`content.cs.tsx` / `content.en.tsx`, same pattern as today), add a
`/podminky` page for the terms and put it into the middleware `SITE_PATHS`
allowlist next to `/soukromi`, link both from the footer, and show "by
continuing you agree to the terms, here is how we handle data" with links
on the login form, the claim dialog, the "I'm new here" registration and
the admin's "Create account from email" flow. Before filling in the
effective dates and deleting the pre-publication notes, re-edit the four
documents to match the round-two decisions: the rewritten section 6
public/hidden split (blocker 1), the Paylibo recipient row (blocker 2)
and the indexable/noindexed split (blocker 3). Per decision 11, keep the
text as short as validity allows and run every user-facing string through
the humanizer conventions.

### 8. Give the Art. 14 notice a path

Policy claim (section 5): admins send new participants a link to the
policy; the terms (section 6) oblige them to.

Reality: the obligation exists only in the unpublished terms. Nothing in
the product reminds an admin, so in practice the notice will not happen.

Work: a small nudge in the admin panel when participants are created (a
note on the Participants form or after "Prefill participants") with a
copyable message containing the policy link. Low tech is fine; zero tech is
not, because the legitimate-interest basis for participants leans on
people actually being told. Under decision 6 this notice carries extra
weight: it is also where a participant learns that their name and balance
are visible to anyone with the link, and that signing in once hides the
balance and the other finance details, while the name stays with the trip
(decision 12 keeps names on the noindexed views for every viewer). The
copyable message must not promise more than that. The banker's version
adds that their payment details are shown for settlement.

### 9. Rate limiting on public endpoints

Policy claim (section 14): "public forms are protected against bots and by
rate limiting."

Reality: Turnstile covers the login and claim forms, but there is no rate
limit anywhere. The magic-link endpoint mails an address supplied by the
caller, so it can mail-bomb a known address, and per-IP retry limits are
absent on all public POSTs.

Work: per-IP and per-address throttling on `magic-link/request`, claim
registration and the decide endpoints. Without this, soften the policy
sentence to Turnstile only; with it, the sentence stands.

### 10. Self-host the external assets or disclose them

Policy claim: neither Unsplash nor Google appears in the recipient table
(section 7).

Reality: the default Background row seeded by
`src/scripts/seed-defaults.ts` points at `images.unsplash.com`, and the
Backgrounds collection accepts external image URLs, so every visitor of a
chata using such a background fetches from Unsplash. The frontend's own
fallback is already self-hosted (`/bg/mountains-1920.avif` in
`ThemeProvider.tsx`); the flow survives only through data. The admin panel
also loads fonts from `fonts.googleapis.com`
(`src/app/(payload)/custom.scss`), a pattern German case law has fined.

Work (rescoped by decision 9): keep the paste-any-URL field, but on save
fetch the image server-side and store a copy in the site's own storage
(size cap and content-type check on the fetch), so visitors never load
from the external host. Repoint the seeded default background at the
self-hosted asset, migrate existing url-type rows in production the same
way, and self-host the two admin fonts. This stays a blocker because
publishing with the flow live would make the recipient table false; once
fetch-and-store lands, no new recipient row is needed.

## Security work the policy's wording already assumes

The policy's section 14 was written not to overclaim, but these belong to
the Art. 32 baseline it gestures at, and PRD §10 lists them as findings:

11. Security headers and a CSP (none are configured today).
12. The `pnpm migrate-from-prod` workflow copies real names, emails and
    IBANs onto developer machines with no anonymization step. Either add
    an anonymizing variant or record the justification and handling rule.
    If kept as is, it also belongs in the Art. 30 record.
13. A recorded backup story: whether Supabase PITR is on, backup lifetime
    and encryption. The policy's "backups overwrite themselves" (section
    10) must be checked against the actual Supabase settings and corrected
    if wrong.
14. A one-page breach procedure naming who assesses and who notifies the
    ÚOOÚ within 72 hours; the policy promises this in section 14.
15. Stolen-session story: JWTs cannot be revoked before expiry and there is
    no "sign out everywhere". The policy does not claim otherwise, so this
    is not a blocker, but record the accepted risk.

## Paperwork with no code component

16. Verify the Supabase project region is in the EU and record it. The
    policy's recipient table says "EU"; if the project sits elsewhere, the
    table is wrong and the transfer analysis changes.
17. Records of processing (Art. 30). The small-organisation exemption does
    not apply (processing is not occasional, includes financial data).
18. The legitimate-interest balancing test for participants-without-
    accounts, written down. It only survives once blockers 1 and 3 have
    landed, which is another reason they gate publication.
19. Processor agreements: confirm DPAs exist with Supabase, Vercel, Resend,
    PostHog and Cloudflare (standard online DPAs suffice) and note each
    provider's transfer mechanism (DPF membership or SCCs). Microsoft acts
    here as an independent controller for its own sign-in.
20. The DPIA-not-required conclusion, recorded with reasons (no large-scale
    processing, no systematic monitoring, no Art. 9 data by design),
    revisited if receipts start arriving with health data despite the
    terms.
21. A maintained inventory of outbound calls (today: Supabase, Vercel,
    Resend, PostHog via the first-party proxy, Cloudflare Turnstile,
    Microsoft OAuth, Open-Meteo from the browser, Google links on click)
    and of client-side storage (cookies plus the localStorage keys
    `zt_theme`, `chata-overview-mode`, `chata-selected-participant-*`,
    `zt_session_refreshed_at`, PostHog's `ph_*` and the service worker's
    offline cache, which the policy's section 11 discloses), with the
    rule that adding an endpoint, cookie or storage key updates the
    inventory and the policy.

## Smaller code items the documents assume

22. "Only adults may hold an account" (policy section 13, terms section 4)
    is enforced by nobody. A checkbox-level affirmation at claim
    registration and a note in the admin create-account flow is enough for
    a service this size.
23. The terms' "we announce shutdown in advance by email" and the policy's
    section 16 change-notification promise need nothing today, but note
    them wherever operational runbooks live, so a future shutdown or policy
    change actually follows them.

## Features at odds with the documents, accepted with eyes open

- **Anonymous trip pages carry real names, balances and the banker's
  payment details.** Kept deliberately (decisions 5 and 6): most
  participants will never sign in, and settlement has to work for exactly
  those people. The compensating controls are the name-free indexable
  surface (blocker 3), the hiding of receipts, emails, non-banker bank
  fields and account-holders' data (blocker 1), and the Art. 14 notice
  telling every participant that one sign-in hides their finance details
  (blocker 8). Residual risk is real and accepted: anyone with the link
  sees who was on the trip, who owes what, and the banker's account
  number (invoice-grade information the banker consents to by taking the
  role; the notice says so). If this ever becomes uncomfortable, the
  fallback designs stay the same: a per-chata secret in the URL or
  sign-in-only trip pages, both of which PRD §13.2 sketches.
- **Receipts can smuggle in Art. 9 data.** A pharmacy receipt is health
  data. The terms forbid uploading such receipts (section 5), retention
  deletes receipts 12 months after settlement (blocker 5), and access
  narrows to chata members (blocker 1). Accepted as residual risk;
  revisit the DPIA note (item 19) if it recurs in practice.
- **The AI Act statement is valid only while the product contains no AI.**
  The policy commits to updating before any AI feature ships. Receipt OCR,
  the most likely candidate, would make the operator a deployer of an AI
  system: transparency duties, a fresh look at Art. 22 GDPR if it fills in
  amounts automatically, and a new processor if it calls an external
  model. Treat "add AI" as "reopen the legal documents first".

## Suggested order

Blockers 1 to 4 and 10 first (they stop ongoing disclosures and, apart
from 1, are small), then 7 and 8 (publication), with 5, 6 and 9 landing in
the same release or immediately after; the paperwork items are an evening of
writing that can run in parallel. This mirrors PRD §14 and keeps the gap
between "documents published" and "documents true" at zero, which is the
whole point of this file.

## Addendum 2026-08-21: Google and Apple sign-in

Sign in with Google and Sign in with Apple joined Microsoft as OAuth
providers (same mechanism: existing accounts only, matched by email, no
account creation at the callback). Both act as independent controllers for
their own sign-in, exactly as Microsoft does in item 19 above. Updated in
the same change: the outbound-calls inventory (item 21 — accounts.google.com,
oauth2.googleapis.com, appleid.apple.com), the processors/transfers record,
the records of processing, both privacy-policy locales (data collected at
sign-in, recipients table, US-transfer sentence, the oauth-state and
oauth-return-to cookie rows) and both terms locales (section 4 sign-in
methods), plus the published page modules of `/soukromi` and `/podminky`.
No new decision was needed: decisions 1 to 13 already cover a sign-in
provider that is an independent controller.

## Addendum 2026-10-13: shopping list and Rohlík

The chata gained a shared shopping list ("Nákup"): signed-in participants
add items; the banker may connect their own Rohlík.cz account (OAuth on
identity.rohlik.cz with dynamic client registration and PKCE) so the server
can search products and fill the banker's Rohlík cart through Rohlík's
official MCP server (mcp.rohlik.cz). Only search text and the merged
product/quantity list go to Rohlík, never participant names or emails;
ordering and payment stay on Rohlík under its own terms, and Rohlík is an
independent controller for the banker's account. The access and refresh
tokens are stored AES-GCM encrypted, never readable through the API, and
removed on disconnect and with the account. The list itself is part of the
trip record (decision 4), readable like the program (decision 5), writable
only by signed-in participants. Product images load from `cdn.rohlik.cz`
in the browser (CSP unchanged, `img-src https:`). Updated in the same
change: the outbound-calls inventory (item 21), the processors/transfers
record, the records of processing, both privacy-policy locales (sections 3,
4, 6, 7, 9, 11 and the version history, version 5) and both `/soukromi`
page modules. Decision 2 holds: the MCP server is called as a plain API,
no AI runs on our side. No new decision was needed.

## Addendum 2026-11-14: Claude connector

Every account can connect Claude (claude.ai, the apps, Claude Code) through
OAuth 2.1 with dynamic client registration and PKCE: consent at
`/oauth/authorize` (signed-in account, read-only or read and edit), tokens
stored only as SHA-256 hashes, redirects limited to Claude's callbacks and
loopback addresses, tokens bound to the issuing origin. The account manages
and revokes its connections at `/claude` (footer link, signed-in only). The
tools never re-implement a rule; they go through the web's own API as the
account (`src/lib/mcp/loopback.ts`), which is what makes decision 6 (locked
participants), the private-expense circle (decision 14), field-level
`privateInfo` access and the bank-field scrub hold through Claude. Recorded
as decision 15. Updated in the same change: both privacy-policy locales
(sections 3, 4, 6, 7, 8, 9, 14, 15 and the history, version 7) and both
`/soukromi` modules, both terms-of-use locales (section 5, version 3) and
both `/podminky` modules, the records of processing, the processors record
(why Anthropic has no row), the outbound-calls inventory (no new outbound
call), the DPIA note, the incident procedure (rotating `PAYLOAD_SECRET`
does not revoke connector tokens) and the retention job (expired tokens,
revoked grants after 30 days, change log after 12 months, unused clients
after 30 days). Deleting a user deletes their connector rows in the Users
beforeDelete hook.
