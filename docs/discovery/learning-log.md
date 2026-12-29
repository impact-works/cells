# Learning log

## Starting position · 17 December 2026

**Founder choices.** Build around AT Protocol. Prioritise the work of maintaining information. Preserve the freedom to move hosts. Keep modelling implicit and the marketing grounded in benefits.

**Desk research.** The [memo](../research/2026-12-17-desk-research/discovery-memo.md) suggests recruiting at the first handoff. B1 and D1 show costs on different sides of different exchanges. S4 and B5 show existing solutions. B4 gives a reason to choose a snapshot. No decision to switch to Cells has been observed in this research.

**Local check.** Running the same code on a clean copy preserved a configured 90% limit, five examples, a field and event history. The untouched control accepted 91%. This historical test covered only same-version local recovery (H11). The original test is in Git commit `5bc6123` at `prototype/workspace-move.test.js`. H10, the buying effect, is open.

**Proposed next decision.** Decide whether to run a paired task by using E1 in [experiments](experiments.md). The initial research recorded no participant recruitment or customer outcomes.

## Message comparison revised before launch · 17 December 2026

**H15 · H03 · E0 · E1.** Founder decision after a review of the landing page against the [research memo](../research/2026-12-17-desk-research/discovery-memo.md). No visitors, signups or results had been collected.

**What decision depends on this?** Which promise to lead with when recruiting for E1 to E3.

**What changed.** The comparison now sets the social introduction against a delegation introduction, “Share the job, not the whole sheet”. The memo rates letting someone update their part as the strongest promise to test. The flexibility introduction it replaces would not have told us about delegation. The Wildflower story now comes first. Each story ends with the same call to action. After signing up, people can say what role they play, describe the system in a line, name who else relies on it and offer a 30-minute call. The question about which tool they would switch from is gone. It contradicted the advice to replace one exchange and leave the rest in place.

**Original H15 wording.** “The social introduction increases the proportion of first-time campaign browsers that sign up compared with the flexible spreadsheet introduction.” The [hypothesis register](hypotheses.csv) holds the replacement.

**Strongest contrary consideration.** A single landing page may not have enough traffic to separate the two introductions. Call offers give a stronger signal per person, but people who offer one select themselves and have seen the page. Record that exposure in E1.

**Decision.** Revise. Agree the uplift, sample size and end rule in [E0](experiments.md) before launch.

## Interview guide revised · 18 December 2026

**E1 · H02.** Follow one real update in depth. We dropped the hypothetical choice between a copy and a link from the first interview. That loses an early indication of preference, but asking may suggest a solution before we understand the exchange. E3 still tests the choice in use. E1 recruitment and decision thresholds are unchanged. This is a change to the plan, with no new participant evidence.

## Landing page examples revised · 19 December 2026

**E0 · H15 · H03 · H02.** Before launch, we replaced “A spreadsheet with a life of its own” with “Update it once. Let others follow.” The social introduction now describes publishing selected fields for independent tools. “Share the job, not the whole sheet” describes people editing their own details. Both address community groups and public research teams. The shared demo shows a booking agent changing dates, a gig guide following them and fees staying private.

The [page](../../landing-page/README.md) labels the examples as fictional and the product as in development. Predictable group hosting and self-hosting are possibilities. This records a copy change only. E0’s decision criteria are unchanged. Signups measure interest. A change of routine and willingness to pay still need separate tests.

## Remix headline and storage pricing · 19 December 2026

**E0 · H15.** The v5 social introduction leads with “One cell. A thousand remixes.” and shows fans building guides, maps and calendars from published dates. The delegation introduction stays the same. Both show the same “First gig free” calculator. The founder chose storage as the pricing unit. The first 1 GB per group free and US$5 per additional GB per month are proposed terms to test.

The public preview collects no signups. E0’s decision criteria are unchanged. A signup on the campaign page would measure interest in the invitation. E5 still needs a real payment decision.

## Headline review · 20 December 2026

**E0 · H15.** The initial v6 draft paired “Social data” with “Share a single cell. Connect entire organisations.” from the founding vision (Git commit `acc7fcd`). The other headline remains “Share the job, not the whole sheet.” We removed the audience line and opening paragraphs from both versions so the demo can show the idea on a phone. The development notice introduces the examples.

“Remixes” and the tour paragraph together suggested a music product. The original line covers more uses, though “organisations” may sound formal to a small group. This is an editorial judgement. We have no new participant evidence. E0’s decision criteria stay the same.

For the public preview the founder chose **“Spreadsheets with a social life.”** It names the product and lets the demo show what “social” means. The earlier v6 draft stayed local. The tagline, delegation headline and E0 criteria are unchanged.

## Private record pricing · 20 December 2026

**E0 · E5.** The founder chose to charge only for private records. The [pricing page](../../landing-page/pricing.html) replaces the storage offer in both introductions. Proposed monthly prices per group are US$0 through 1,000 private records, $15 through 25,000, $35 through 250,000 and $79 through one million. A row with any private field counts once. Public records and collaborators are unlimited. The thresholds and counting rule are proposals to test.

The calculator runs in the browser. E0 still measures interest in the invitation and its decision criteria are unchanged. We have no new participant evidence. Public datasets still cost money to serve. Check hosting costs and whether people understand how mixed records count before offering a paid pilot in E5.

## Benefits before the stories · 20 December 2026

**E0 · H15 · H03.** The founder wanted visitors to see what they gain before reading the examples. Both introductions now show “Keep everyone up to date with one edit”, “Let people update their own details” and “Let others build on your work” below the demo. The four stories follow in the same order.

This is a copy choice. We have no new visitor evidence. The extra scrolling may affect how many people reach each story, so keep those results separate from earlier versions. E0 still compares the headlines and its criteria are unchanged.

## Pilot signup · 27 December 2026

**Interface observations.** On [Leaflet](https://leaflet.pub/), the login dialog leads with an Atmosphere handle and offers email as an alternative. The signup tab directs new writers to Bluesky. [Email newsletters](https://lab.leaflet.pub/3mleufqg5gc2x) have a separate subscriber journey. [Tangled signup](https://tangled.org/signup) starts with email, while [sign-in](https://tangled.org/login) asks for a handle. [pckt](https://pckt.blog/login) leads with email and password and offers a handle link. These observations cover public screens only. No accounts were created.

**Documented precedent.** [Terrain Viewer](https://terrain-viewer.iconem.com/docs/features/saved-views/) sends someone straight to Bluesky and accepts a handle for other providers. [AT Protocol OAuth](https://atproto.com/specs/oauth) supports starting with a known server.

**Proposal to test.** Use the [pilot invitation](../story-map.yaml) to skip entering the email again. Keep email and Bluesky visible both when joining and when returning. A handle-first design accommodates more providers equally, but requires everyone to recognise a handle. We have no evidence yet that people will find the alternative provider link or remember which method they chose. Try asking someone to join, then return from a signed-out browser without the invitation. Watch for an accidental second Account or a search for the original email.

## Adding an entry

- What did we expect?
- What actually happened?
- What have we changed our minds about?

Use anonymous case IDs. Keep names, contact details, consent records and original files outside the repo.

Record the decision, the strongest contrary evidence and what would change our decision. If a hypothesis changes, keep the original wording alongside the revision.
