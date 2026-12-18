# What we decided and why

**Founder direction, 17 December 2026.** The [vision](VISION.md) describes what we want people to be able to do. The [persona review](research/2026-12-17-desk-research/personas-and-evidence.md) compares our assumptions with public accounts.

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

The landing page uses a four-colour Cell symbol, a dark wordmark and a shared text baseline. Keep the friendly characters and clear spreadsheet references. The primary action is **Get early access**. The introduction compares social data with safe delegation. The research suggests delegation is the strongest promise to test. Every story ends with the same call to action. After signing up, people can describe what they maintain and offer a call, which feeds [E1](discovery/experiments.md). The illustrated examples below are scenarios. Figures and outcomes are illustrative, including those inspired by 606 and Wildflower. None is a customer endorsement.

| Scene | What the visitor should understand | Unanswered question |
|---|---|---|
| Wildflower Ski Days | Families correct their own rental choices. A coordinator controls tickets. The ski hill receives totals. | Does an editable receipt solve everything? Can every party predict who sees what? |
| Daybreak tour | A date updated once reaches the crew, the website and a fan’s calendar. Fees stay private. | Will someone outside the organisation reuse the date and accept future corrections? |
| 606 Arts Space | Room rents feed a budget. A board member can explore buying the building without altering agreed figures. | Which inputs must stay live and which assumptions belong only to the person exploring? |
| Research data | Another researcher can group shared observations differently and discover a pattern. | Does a later correction need to update the analysis, prompt a review or leave a cited version frozen? |

Treat Google Sheets and Calendar as examples of replaceable connections. The ambition is for people to plug in services as they would in Zapier. Public data in a shared vocabulary could feed compatible apps and custom sites. A private approval workflow needs its own access checks. A copy already made public cannot be recalled by hiding a dashboard.

## Design choices

- **One domain first.** An entity might be a room. A command asks to assign a share. A rule checks the total. An accepted event changes the history from which a grid can be rebuilt. Keep names, properties, descriptions and worked examples available to maintainers.
- **Make the default path feel like editing.** A prospective rule might start with a sentence such as “Parents can change rentals until Friday”. Ask for an example only when there is ambiguity. H05 asks whether people can define rules as they work.
- **Share deliberately.** Explore spaces for editors, viewers and subsets of records or fields. A recipient must never receive a concealed field in a downloaded payload. The private access design, including revocation, remains open. No production permission system exists here.
- **Keep behaviour portable.** Open protocols can let compatible apps exchange records. Running the rules requires compatible software and configuration. Cells uses the [MIT License](../LICENSE). We intend to support self-hosting and a choice of providers. An independent hosting guide, authentication, migrations and recovery still need work.
- **Reserve custom code for what the built-in actions cannot express.** Possible extensions include integrations, specialised calculations and custom views. We still need to learn which rules people want to express themselves.

The [landing page](../landing-page/README.md) illustrates these ideas. The site implements the tour interaction, early access signup and a messaging experiment.

## Open decisions

- How can someone build on a shared record while keeping their own calculations and assumptions?
- Which changes should flow automatically, which need approval, and when should someone keep a fixed version?
- How can people see who will be affected before they change a rule?
- What would convince a team that it can move its data, history and rules to another host? Who pays to maintain that option?

The [hypothesis register](discovery/hypotheses.csv) links these questions to proposed experiments.
