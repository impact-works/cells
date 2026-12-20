# Cells · Who needs social data?

**Product discovery memo · 17 December 2026**  
34 public accounts from 29 discussions and articles, cross-checked against five studies. A companion to *Cells — Vision, Personas and Benefits*.

**19 December follow-up.** The [persona update](../2026-12-19-airtable/personas.md) recommends starting with a directory editor and a listed organisation. It compares that handoff with public research releases and returning volunteer signups, using eight additional accounts. The original sample and findings below are unchanged.

## Start with the first handoff

**Recruit the person whose spreadsheet or home-made app has become somebody else’s job.** They built something useful. Now a manager wants twelve colleagues to run it, a volunteer needs to correct their own entry, or a new employee has to explain last month’s numbers. This is the point at which the original builder’s private assumptions start costing other people time.

That is the best **recruitment hypothesis** from this research. It joins two roles in the vision, the accidental software developer and the orchestrator. Sometimes they are the same person. When they differ, find both. The builder can explain the workaround. The person responsible for operations can explain what a mistake costs and who could authorize a change.

**The strongest promise to test**

> Let someone update their part of your spreadsheet without handing over the whole thing.

**The bigger bet behind it**

> Everyone can build their own tools and still agree on what happened.

The first promise has concrete examples of people asking for help. The second could distinguish Cells from forms and portals. Test them separately. A successful form says very little about demand for a reusable model.

## Four stories that changed the recommendation

### 1 · The request to roll out a demo changed the job

A [logistics intern](https://www.reddit.com/r/nocode/comments/1uovyi5/i_vibecoded_an_internal_tool_at_work_how_do_i_go/) turned a spreadsheet and whiteboard into a truck-loading demo. A manager wanted twelve people using it each morning. The intern was still on sample data and suddenly had to think about who would answer the phone at 6 a.m. In a [sales team](https://www.reddit.com/r/nocode/comments/1y9flm0/permissions_are_where_my_vibe_coded_crm_goes_to/), a builder reported a working CRM after two days, then repeatedly broke login or the dashboard trying to restrict reps to their own deals.

The intern was anticipating risk. The CRM builder had already experienced rework. Recruit at the moment someone says “can the rest of the team use this?” and ask what actually happened next. A [hotel receptionist](https://www.reddit.com/r/vibecoding/comments/1m58ksf/comment/n4bi4vk/) did get three departments using a room-status app. Integrating existing hardware consumed much of the effort. Permission controls alone would have missed that problem.

### 2 · The cost of an app can land on someone who never asked for it

A [Jira user](https://news.ycombinator.com/item?id=50908326#:~:text=estetlinus) reported moving tickets in Jira and manually updating percentages in a manager’s Lovable app. In the same discussion, [another employee](https://news.ycombinator.com/item?id=50908326#:~:text=onion2k) described independently built productivity tools producing conflicting numbers. A [third team](https://news.ycombinator.com/item?id=50908326#:~:text=jrecyclebin) used a notebook scanner, tray app, activity reconstruction and one-click web app for time entry. They shared integrations and authentication. A [fourth participant](https://news.ycombinator.com/item?id=50910413) considered dashboards over Jira cheap enough to duplicate freely.

These are four witnesses in one discussion. They suggest a distinction worth testing. Let people duplicate screens. Look for a cost when they duplicate the **obligation to record something** or the **authority to decide what it means**. The time-entry story demonstrates shared infrastructure. It leaves open how much agreement was enforced by software.

### 3 · A portal can move the chore across the table

One [team tracking about 40 vendor jobs](https://www.reddit.com/r/smartsheet/comments/1ygicti/how_do_i_turn_a_smartsheet_into_a_real_app_with/) estimated that copying emailed updates consumed hours each week. They wanted vendors to edit just one or two fields on their own jobs. Elsewhere, a [supplier](https://www.reddit.com/r/procurement/comments/13woch6/) described uploading a PDF invoice to a customer’s portal and then typing in its contents, line by line. These are different organisations.

A [supplier-side security team](https://www.reddit.com/r/cybersecurity/comments/1dgh3rb/ways_to_help_answer_security_questionnaires/#:~:text=We%20setup%20a%20Trust%20Center) reported fewer bespoke questionnaires after publishing evidence that customers could review under confidentiality terms. Some customers still required their own format. Ask both parties to show the last exchange. Count total re-entry, approvals and follow-up messages across both organisations. Find out whose version the recipient will accept.

### 4 · The person who needs the model most may arrive after the builder leaves

A [treasury analyst](https://www.reddit.com/r/FPandA/comments/1ttm5b8/inherited_a_mess_and_dont_know_where_to_begin/) inherited cash-flow workbooks six months after the predecessor left. Even with Power Query and VBA skills, they were unsure whether to repair or rebuild them. A [local government employee](https://www.reddit.com/r/excel/comments/1q7pi6s/i_found_the_most_cursed_excel_workflow_know_to_man/) traced a shared refresh to one colleague opening an Excel file. In a [study of 15 people reading others’ spreadsheets](https://www.microsoft.com/en-us/research/publication/spreadsheet-comprehension-guesswork-giving-up-and-going-back-to-the-author/), 12 decided to go back to the author for clarification.

This adds a missing role to the vision. A successor needs to discover what a number means, where it came from, who owns it and which decisions will change if they edit it. **Can a second person safely change a rule without calling the author?** That is a sharper usability test than asking whether the rule editor looks simple.

## What survives of the persona hypotheses?

Evidence ratings describe the fit between a reported problem and a persona. They do not measure segment size, conversion or willingness to pay. Roles overlap.

| Persona | Evidence and limits | Decision for discovery |
|---|---|---|
| **Accidental software developer** | Strong fit. A [shipping worker](https://www.reddit.com/r/MSAccess/comments/1jsvm3b/my_access_experience/) learned joins and built a returns system. An [attendance tracker builder](https://community.airtable.com/base-design-9/help-attendance-log-with-add-new-record-option-in-a-form-or-interface-31248) needed a form to find or add related people. Both started from a task. | Retain as primary builder. Screen for a system someone else now depends on. Test incremental changes to their existing sheet. |
| **Orchestrator** | Strong fit. [Half-completed records](https://community.smartsheet.com/en/discussion/140772/can-you-uses-forms-to-populate-fields-in-existing-rows-instead-of-creating-an-entirely-new-row), [manual vendor updates](https://www.reddit.com/r/smartsheet/comments/1ygicti/how_do_i_turn_a_smartsheet_into_a_real_app_with/) and [packer access costs](https://www.reddit.com/r/googlesheets/comments/1mf2zkk/looking_for_a_google_sheets_alternative_to/) show concrete coordination work. Several had adequate alternatives. | Recruit alongside the builder. Ask who carries the cost, controls the budget and can retire the old step. |
| **Independent collaborator** | Moderate evidence of repeated work. [Invoice entry](https://www.reddit.com/r/procurement/comments/13woch6/) and [multiple portals](https://www.reddit.com/r/Accounting/comments/13vi6bc/) show friction. [Reusable evidence](https://www.reddit.com/r/cybersecurity/comments/1dgh3rb/ways_to_help_answer_security_questionnaires/#:~:text=We%20setup%20a%20Trust%20Center) helps where clients accept it. Demand for linking systems directly remains uncertain. | Interview the other side of each handoff. Offer a way to reuse something they already maintain. Observe whether they choose it. |
| **Occasional contributor** | Direct but narrow evidence. One [respondent needed a correction](https://www.reddit.com/r/techsupport/comments/vcbk1m/can_i_edit_a_google_form_after_i_submitted_it_and/). Another [feared losing a response](https://support.google.com/docs/thread/306984516/did-i-accidentally-wipe-out-my-google-forms-response?hl=en). Other accounts mostly come from organisers. | Prioritise a receipt, a clear explanation of visibility and a return path. Test with people who did not help configure the system. No evidence that they want a permanent account. |
| **AI-enabled builder** | Strong evidence of challenges in [roles](https://www.reddit.com/r/nocode/comments/1y9flm0/permissions_are_where_my_vibe_coded_crm_goes_to/), [regressions](https://www.reddit.com/r/Base44/comments/1u3s6hg/is_base44_actually_reliable_for_building_a_real/) and [related data](https://www.reddit.com/r/lovable/comments/1rpbdrk/rebuilding_my_app_from_scratch_lovable_vs_cursor/), alongside [successful deployment](https://www.reddit.com/r/manufacturing/comments/1y9jucx/comment/19tfvalg70136/) and [improved working practices](https://kimdoyal.substack.com/p/how-i-built-my-own-platform-website). | Treat AI use as a way people build across roles. Recruit both AI users and spreadsheet-only builders. Test whether the same safeguards help both. |
| **Successor or maintainer** · new | Concrete handover problems in [finance](https://www.reddit.com/r/FPandA/comments/1ttm5b8/inherited_a_mess_and_dont_know_where_to_begin/) and [government](https://www.reddit.com/r/excel/comments/1q7pi6s/i_found_the_most_cursed_excel_workflow_know_to_man/), reinforced by [observed spreadsheet comprehension](https://www.microsoft.com/en-us/research/publication/spreadsheet-comprehension-guesswork-giving-up-and-going-back-to-the-author/). Buying authority is unclear. | Include a colleague who did not build the workflow in every pilot. Evaluate them separately before elevating this to a buyer persona. |

## Five product hypotheses under pressure

| Hypothesis | Assessment | What would weaken it further |
|---|---|---|
| AI builders need guardrails. | **Supported for specific tasks.** People report abandoned builds and recurring breakage. [Research on prototyping](https://hcirxiv.org/2026.chi.481/) also finds a gap at deployment. The [factory replacement](https://www.reddit.com/r/manufacturing/comments/1y9jucx/comment/19tfvalg70136/) and [personal transcription tool](https://michaelcrist.substack.com/p/clone-apps-ai) show when bespoke work can be enough. | Builders reliably make sensitive changes with their current tools, or their main cost is integration and hosting. |
| Independent development creates dead ends. | **Sometimes.** [Abandonment](https://www.reddit.com/r/lovable/comments/1rpbdrk/rebuilding_my_app_from_scratch_lovable_vs_cursor/), [duplicate work](https://news.ycombinator.com/item?id=50908326#:~:text=estetlinus), [conflicting measures](https://news.ycombinator.com/item?id=50908326#:~:text=onion2k) and [lost knowledge](https://www.reddit.com/r/FPandA/comments/1ttm5b8/inherited_a_mess_and_dont_know_where_to_begin/) have different causes. These problems also predate AI. We found no basis for estimating an AI-driven increase. | People replace tools cheaply while keeping a reliable source underneath, as in [Jira dashboards](https://news.ycombinator.com/item?id=50910413). |
| Modelling is social. | **Supported where decisions depend on a definition.** [Insurance staff](https://www.reddit.com/r/BusinessIntelligence/comments/1s077q9/comment/obtul19/) disagreed over when a policy should count and when commissions should be due. [Airbnb](https://medium.com/airbnb-engineering/how-airbnb-achieved-metric-consistency-at-scale-f23cc53dea70) invested in common definitions, computation and ownership. | Teams can already resolve disagreements cheaply in conversation, or the remaining conflict is over incentives that no editor can settle. |
| Apps can be disposable while models endure. | **Plausible, commercially unproven.** [Time tracking](https://news.ycombinator.com/item?id=50908326#:~:text=jrecyclebin) and a [factory’s read-only Model Context Protocol (MCP) service](https://www.reddit.com/r/manufacturing/comments/1y9jucx/comment/19tfof17q877p/) show reuse. They do not demonstrate demand for portable write rules, event history or a paid modelling platform. | The second builder prefers a copy or an existing API, and the owner incurs little extra maintenance. |
| Teams need to share only part of a model. | **Supported for selective access.** A [customer picker](https://community.airtable.com/jobs-board-16/have-customers-update-their-own-records-through-unique-link-form-41100) listed every customer. A [client](https://www.reddit.com/r/Airtable/comments/1sezgnu/giving_access_to_customers_and_3rd_parties/) wanted approved versions after trying a live feed. Evidence for arbitrary cell-level permissions and continuous subscriptions is thin. | Record ownership, ordinary forms, protected ranges or a published extract solve the recurring problem just as well. |

### What this means for modelling in Cells

In [the insurance account](https://www.reddit.com/r/BusinessIntelligence/comments/1s077q9/comment/obtul19/), marketing counted applications, underwriting counted approvals and actuaries cared about exposure. Agreement on a single policy count could destroy information. Keep the events that people can agree happened. Let each group explain the measure it derives from them. The decision about when a commission is due still needs an owner.

**Illustrative budget example, invented for a test.** A team has a $10,000 budget. It has approved a $2,000 order and paid $500 against that order. A project lead has $8,000 left to commit. Finance has $9,500 left to pay out from the original allocation. The same events support both figures. Ask a participant to explain the difference, record a second payment and check that it does not consume the commitment twice.

For an initial single domain, expose the record, allowed action, resulting event, owner and a worked example when someone needs them. A spreadsheet edit, a form and an external AI assistant using MCP should face the same permissions and rules. The research has yet to establish how early people will define these, whether they will write executable examples, or which workings of AT Protocol they will value. Preserve the architecture choice separately from the customer promise.

## What people already use, and what they might pay for

- An [event organiser](https://www.reddit.com/r/googlesheets/comments/1ql1r78/struggling_to_set_the_correct_permissions_so_that/) eventually made protected ranges work because everyone could see all signups. A [nonprofit](https://www.reddit.com/r/Airtable/comments/1sezgnu/comment/of1f9c0/) combined filtered Airtable profiles and prefilled Fillout forms. Include both patterns as comparisons.
- A [campaign operator](https://community.airtable.com/jobs-board-16/have-customers-update-their-own-records-through-unique-link-form-41100) offered to pay for help. [Hotel management](https://www.reddit.com/r/vibecoding/comments/1m58ksf/comment/n4bi4vk/) reportedly offered payment to the builder. Both suggest a budget for solving a specific problem. Neither establishes recurring platform revenue.
- An [e-commerce coordinator](https://www.reddit.com/r/googlesheets/comments/1mf2zkk/looking_for_a_google_sheets_alternative_to/) liked Airtable but balked at subscriptions for 21 people. Test a price per workflow or workspace with occasional participation included. This is a pricing hypothesis, with no validated price point.
- A [supplier answering weekly questionnaires](https://www.reddit.com/r/cybersecurity/comments/1n0hdck/how_do_you_automate_answering_security/) already had a knowledge base that went stale. Even a shared record needs someone responsible for keeping it current.

## When will people agree to model their work?

The stories show people trying to add restrictions after an initial success. We found little evidence that they would voluntarily define a complete model before entering data. There is also no clear evidence that people will trade away the freedom to make a new tool in return for consistency.

Give half the builders a blank grid and let a sharing request trigger the first rule. Give the others a simple rule and example to complete before entering a record. Observe where they abandon the task, whether the rule matches their intent, and whether they come back to change it. Let a second builder choose whether to reuse that rule. Ask what freedom they felt they lost.

## A two-week discovery project

These are proposed decision thresholds for a small pilot. They are starting points for deciding what to try next.

**Week one · Find the moment of need.** Recruit six people who maintain an operational spreadsheet or internal app. Include three who have recently built with AI and three who have not. Include at least two teams who say their current arrangement works well. Ask each to bring a redacted example of a recent handoff. Speak separately to a contributor, supplier or successor at three of the organisations.

1. Show me the last time someone else needed to change something in this system. What did they send you? What happened next?
2. Walk me through the last correction. How did you know whose version to trust? Who had to be told?
3. Which other tool consumes this information? Show me the last time the two disagreed. What decision waited?
4. What did the last person who took this over have to ask? What would happen if the author were unavailable?
5. What have you already tried, paid for or decided against? Who made that call?

Proceed to a pilot if at least three owners can show a recurring cost and two will bring a colleague and a real, redacted workflow back. If they cannot, revisit the recruitment criteria before building more features.

**Week two · Separate the value of a handoff from the value of a shared model.**

| Trial | What to observe | Decision |
|---|---|---|
| **Delegate one update** | With four pairs, compare the existing method against a prototype. Use a fictional ski registration. A parent may change their own rental request before cutoff. A coordinator controls ticket orders. Check attempts to access a different family, a forbidden field and a late edit. Measure total time, follow-ups, duplicates and whether the contributor can confirm the saved state. | Continue if three pairs complete the change unaided, total effort falls in at least three and no forbidden access succeeds. Any unintended disclosure or write blocks a live pilot. |
| **Change a rule after handover** | Give four successors a cutoff change. Compare a description alone with a description plus worked examples, alternating the order on matched tasks. Test a permitted change, an exception and a refusal. Check their prediction against the actual result. | Keep examples prominent if more people succeed with them and can explain the exception. If they ignore them or gain false confidence, revise the interaction. |
| **Build a second tool** | Offer three independent builders an export and a shared interface to the same records. Let them choose. Change a rule in the original system, then observe stale values, rejected actions and manual repairs in their tools. | The stronger social-data hypothesis advances if at least two voluntarily reuse the shared model and handle the change without duplicating its rule. If only the first trial works, focus on delegation. |
| **Test commitment** | Ask owners to use it for the next real cycle and identify the budget holder. Offer a specific paid pilot with the price agreed in advance. | Separate a scheduled trial from a paid commitment. Record the response and the reason for each offer before inferring demand. |

## Research notes and limits

Five parallel searches covered spreadsheet builders, AI-built internal apps, fragmented tools, selective sharing and counterexamples. Follow-up searches sought suppliers and form respondents directly. Search themes included *inherited workbook*, *vibe coded CRM permissions*, *tools different numbers*, *forms existing row*, *supplier portal re-enter invoice* and *edit submitted response*. We selected specific episodes with a task, a consequence or a workaround, including successful alternatives. We excluded generic opinions as standalone cases.

The companion [story library](story-library.html) contains 34 paraphrased accounts from 29 distinct public discussions and articles published in 2021–2026. Four accounts share one Hacker News thread, two share an Airtable thread and two share a manufacturing thread. A companion post by the same author supplies background to C5. Dates are publication or thread dates, not necessarily incident dates. Four entries rely on indexed text where direct retrieval was incomplete. Follow the original links before quoting or seeking permission for public case studies.

This is a purposive English-language sample. Help forums favour problems, creator accounts can favour success, and anonymous claims are unverified. These accounts establish that particular situations occur. They cannot tell us how often, whether AI caused them, how the alternatives behave today or how much anyone will pay for Cells. No interviews, pilots or purchases were conducted in this research.

### Five studies used to check the stories

1. [From Prompting to Verification](https://arxiv.org/abs/2605.24521) · Fawzy, Tahir and Blincoe, 2026 preprint. Survey of 162 vibe coders. Experience was associated with differences in verification practices despite similar perceptions of strengths and limitations. Self-reported practices do not establish failure rates.
2. [From Throw-Away to Takeaway](https://hcirxiv.org/2026.chi.481/) · Kobiella, Breidenstein and Schmidt, CHI 2026. Survey of 85, interviews with 31 hackathon participants and eight practitioners. Rapid prototyping and trouble moving into long-term maintenance can coexist.
3. [Spreadsheet Comprehension](https://www.microsoft.com/en-us/research/publication/spreadsheet-comprehension-guesswork-giving-up-and-going-back-to-the-author/) · Ragavan, Sarkar and Gordon, CHI 2021. Fifteen spreadsheet readers spent roughly 40% of their time seeking additional information. The small observed sample supports testing handover directly.
4. [Spreadsheet Guardian](https://onlinelibrary.wiley.com/doi/full/10.1002/smr.1934) · Kulesz and colleagues, 2018. Controlled experiments did not establish a significant improvement in correctness during maintenance. There were indications of lower overconfidence. Measure actual safe changes alongside confidence.
5. [Governing Citizen Development to Address Low-Code Platform Challenges](https://aisel.aisnet.org/misqe/vol23/iss3/6/) · Viljoen and colleagues, 2024. Thirty interviews with citizen developers and platform experts highlighted the role of technical expertise and platform controls. Validate who performs that work in small teams.
