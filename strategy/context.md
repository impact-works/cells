# What we decided and why

**Founder direction, 17 December 2026.** This is a synthesis of the working conversation. The [original vision](founding-vision.md) records earlier thinking. These decisions describe intent. The [research](../research/personas-and-evidence.md) is the check on that intent.

## The enduring idea

Cells is the working title. **Social data** is the tagline. The ambition is to let anyone comfortable with a spreadsheet build the kind of system a team once needed a developer to maintain. Think of the accessibility of Microsoft Access, FileMaker Pro and Rails. Now imagine two people building different tools and still trusting each other’s updates.

Start with a small handoff. You share the part someone needs, they put it to work in their own system, and both of you stay in control. That might mean a live date, a budget figure after approval, or a published set of research observations that anyone can build on. If a vendor changes direction, you should be able to move the information and the way it behaves to a host you trust.

## How the idea changed

| Earlier emphasis | Current direction | Why it matters |
|---|---|---|
| Let people vibe-code apps that read open data | Prioritise entering, correcting and maintaining information together. Keep custom read apps possible. | A beautiful view won’t fix the obligation to enter the same change twice. |
| Start by designing the data model | Let people give a field meaning, set a cutoff or add a rule as they work. Reveal structure when it helps. | Modelling happens in ordinary actions. Keep it out of the customer promise. |
| Replace a spreadsheet wholesale | Try replacing one repeated exchange while the rest of the process stays put. | Discover whether one party can start before their partners switch. |
| Sell flexibility | Ask whether connected data motivates a switch beyond spreadsheet flexibility. | Compare against good forms, filtered views and software a team could realistically configure. |
| Lead with AT Protocol | Keep AT Protocol as a deliberate architectural commitment. Show what people gain from choosing their own tools and hosts. | The founder chose the foundation. Customers have yet to show which freedoms matter. |
| Build a modelling assistant | Offer a Model Context Protocol (MCP) server for the user's own assistant. | A person or an AI should face the same approved actions. Use AI lightly in the story. |
| Demonstrate every case interactively | Use a playful, moving hero with a real tour-date interaction. Illustrate the rest. | Show outcomes quickly. The page invites early access and avoids technical setup language. |

## What the site is trying to communicate

Version 11 uses a four-colour Cell symbol, a dark wordmark and a shared text baseline. Keep the friendly characters and clear spreadsheet references. The primary action is **Get early access**. The illustrated examples below are scenarios. Figures and outcomes are illustrative, including those inspired by 606 and Wildflower. None is a customer endorsement.

| Scene | What the visitor should understand | Unanswered question |
|---|---|---|
| Daybreak tour | A date updated once reaches the crew, the website and a fan’s calendar. Fees stay private. | Will someone outside the organisation reuse the date and accept future corrections? |
| Furniture workshop | Keep Sheets for the supplier. Adjust the plan immediately. Approve a customer date separately. | Is the need to change a rigid process stronger than the need to stay connected? |
| 606 Arts Space | Room rents feed a budget. A board member can explore buying the building without altering agreed figures. | Which inputs must stay live and which assumptions belong only to the person exploring? |
| Wildflower Ski Days | Families correct their own rental choices. A coordinator controls tickets. The ski hill receives totals. | Does an editable receipt solve everything? Can every party predict who sees what? |
| Research data | Another researcher can group shared observations differently and discover a pattern. | Does a later correction need to update the analysis, prompt a review or leave a cited version frozen? |

Treat Google Sheets and Calendar as examples of replaceable connections. The ambition is for people to plug in services as they would in Zapier. Public data in a shared vocabulary could feed compatible apps and custom sites. A private approval workflow needs its own access checks. A copy already made public cannot be recalled by hiding a dashboard.

## Product boundaries for the next agent

- **One domain first.** An entity might be a room. A command asks to assign a share. A rule checks the total. An accepted event changes the history from which a grid can be rebuilt. Keep names, properties, descriptions and worked examples available to maintainers.
- **Make the default path feel like editing.** A prospective rule might start with a sentence such as “Parents can change rentals until Friday”. Ask for an example only when there is ambiguity. The current demo exposes a Model tab. Its explicit editor is an engineering experiment. H05 tests the quieter approach.
- **Share deliberately.** Explore spaces for editors, viewers and subsets of records or fields. A recipient must never receive a concealed field in a downloaded payload. The private access design, including revocation, remains open. No production permission system exists here.
- **Keep behaviour portable.** Open protocols can let compatible apps exchange records. Running the rules requires compatible software and configuration. The founder intends open source, self-hosting and a choice of providers. A software licence, independent hosting guide, authentication, migrations and recovery still need work.
- **Reserve custom code for what the built-in actions cannot express.** Possible extensions include integrations, specialised calculations and custom views. The current allocation rule runs in JavaScript. No evidence yet says what a general rules language would need to support.
- **Stay honest about what runs.** The [prototype](../prototype/README.md) is a local event log, grid and MCP server with fictional data. Its transport resembles AT Protocol records. It has no live personal data server, network sync or authenticated roles. The [landing page](../landing-page/README.md) is independent. Its signup service is real when configured with a persistent store.

## Open decisions

What counts as retiring an old process if one partner stays in Sheets? Who is accountable when a published correction changes another team’s decision? Can the consumer retain an approved version? Which definitions must be shared, and where can teams disagree? Would a buyer need proof of recovery or self-hosting before adoption? Who pays to maintain that option? Which audience gives us the shortest route to observing a second correction?

Use the [hypothesis register](../discovery/hypotheses.csv) to select an experiment. The architecture and the names of these scenarios are choices. They are not findings about market demand.
