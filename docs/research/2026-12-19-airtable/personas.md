# Who keeps a shared fact up to date?

*19 December 2026 · Airtable desk research · Recruitment hypotheses for Cells*

**Start with a community directory editor and one organisation listed in it.** Ask each to reconstruct the last correction to opening hours. If the organisation changed its own listing on Monday, who else had to do something before a visitor saw the right hours?

This pair tests what is distinctive about Cells. A volunteer editing a shift can tell us about delegation. A directory editor deciding whether to accept a change from another organisation can also tell us when a continuing link earns their trust.

These are three places to look for the [six roles in the original persona review](../2026-12-17-desk-research/personas-and-evidence.md). The scenarios and questions below are illustrative. The [eight public accounts](stories.csv) are a separate sample from the December 17 review. We have no interviews or purchases from these groups yet.

## Directory

**Community directory editor and service provider** · Orchestrator and independent collaborator. The person who built the directory may also maintain the import.

The provider knows its opening hours. The editor answers for what the directory tells visitors. The same correction can mean two jobs, updating a listing and deciding whether to trust it.

- **Evidence.** Benetech found substantial overlap across eleven regional directories [A1](https://openreferral.org/introducing-benetech-service-net/). Some duplication may pay for independent checks. Open Referral already demonstrated an Airtable template with an open API [A2](https://openreferral.org/stone-souping-social-service-information-with-airtable/). A membership organiser also needed private notes and control over which profiles appeared [A7](https://community.airtable.com/base-design-9/member-directory-internal-notes-45482). They reported a design question, with no evidence of a privacy incident.
- **Ask both sides.** “What changed last time? Where did you enter it? Who checked it? What happened to the private notes?” Ask the editor to show a correction they held back. Find out who maintains any import and who could retire it.
- **Test the offer.** Let the provider publish selected fields once. Show the editor the source and what changed, with a choice to review it. Favour a continuing link if it saves work on both sides over repeated corrections. When an approved file or an existing feed works well, ask what would justify switching.

## Research

**Public research data steward and downstream analyst** · Builder and independent collaborator. Include the successor who will have to reproduce the work after the original author leaves.

A steward corrects a sampling location. An analyst needs the corrected value for a public map and the exact earlier version behind a published result. Ask which one they would change.

- **Evidence.** Nebraska staff used scripts and extra fields to preserve the meaning of linked humanities records outside Airtable [A3](https://journal.code4lib.org/articles/17914). They still expected to keep using it. VaccinateCA migrated after reaching record limits [A4](https://simonwillison.net/2021/apr/12/porting-vaccinateca-to-django/), but had specialist developers and unusually rapid growth. A ranger team already collected data offline in another tool [A8](https://community.airtable.com/base-design-9/newbie-hoping-to-replace-jotform-to-help-african-wildlife-rangers-31620). Ask field teams about connectivity before assuming they need a new tool.
- **Ask both sides.** “Show me the last release someone else reused. How could they tell what changed? Which links, identifiers or definitions needed repair?” Ask a successor how they would rebuild the output. Find out who approves publication and who funds hosting when a grant ends.
- **Test the offer.** Give the analyst linked records with source identifiers and a correction. Compare a dated release they can cite with a feed they can follow. If they need a stable release, prioritise reproducible exports. A migration problem alone offers little evidence for live updates.

## Volunteers

**Volunteer coordinator and returning volunteer** · Orchestrator and occasional contributor. Look for a coordinator who built the original signup sheet. Ask who controls the budget separately.

A returning volunteer wants a different shift. The coordinator needs one person on file, a history of past shifts and a reliable headcount. A second signup can leave the coordinator reconciling records by hand.

- **Evidence.** A festival organiser anticipated duplicates on the second event [A5](https://community.airtable.com/base-design-9/how-to-build-a-base-for-volunteer-management-without-duplicates-update-record-issue-30844). We lack the volunteer’s account. An education nonprofit explored splitting workspaces because of seat costs [A6](https://community.airtable.com/base-design-9/sync-between-team-workspace-and-free-workspace-31946). An existing filtered profile and prefilled form already suited one small board [B5](../2026-12-17-desk-research/story-library.html#B5), according to its builder.
- **Ask both sides.** “How did you find and correct the booking? How did you know it worked?” Ask the coordinator who still had to retype it. Ask the budget holder about the last person they left out because of cost and what they did instead.
- **Test the offer.** Compare editing just your own entry with a good return link and receipt. Keep a simpler form if it works. A request for affordable access leaves open whether the group would pay for hosting or could run it themselves.

## How to use this in discovery

Use these pairs within the [existing interview sample and decision rules](../../discovery/experiments.md). Keep the AI and non-AI mix and include teams happy with their setup. In E1, start with the last real correction, using fictional details. Ask separately before showing the demo. Count total effort across both sides, including review, repair and support.

Use E2 for safe delegation and E3 for following corrections. Test public reuse with intentionally public examples only. Keep private fields out of published records. For E5, trace who approved the last purchase, who could veto it and why. Interest in open source, successful reuse, a retired manual step and a paid hosting agreement are four different outcomes.
