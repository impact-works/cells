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
| Lead with AT Protocol | Build on AT Protocol Spaces. Show what people gain from choosing their own tools and hosts. | The founder chose the foundation. Customers have yet to show which freedoms matter. |
| Build a modelling assistant | Offer a Model Context Protocol (MCP) server for the user's own assistant. | A person or an AI should face the same approved actions. Use AI lightly in the story. |

## Design choices

- **One domain first.** An entity might be a room. A command asks to assign a share. A rule checks the total. An accepted event changes the history from which a grid can be rebuilt. Keep names, properties, descriptions and worked examples available to maintainers.
- **Make the default path feel like editing.** A prospective rule might start with a sentence such as “Parents can change rentals until Friday”. Ask for an example only when there is ambiguity. H05 asks whether people can define rules as they work.
- **Build around AT Protocol Spaces.** [Spaces](https://atproto.com/guides/spaces) are the foundation for how Cells stores and shares permissioned records. Each Space defines who can access the records placed in it. Cells must give builders a way to share selected records and fields so every recipient receives only the data they’re entitled to see. How Cells maps those selections to Spaces, handles revocation and deletion, and verifies those behaviours remains open. The [planned verification](discovery/experiments.md#e6--can-other-tools-and-hosts-honour-the-rules-h11-h12-h17) uses fictional records before any trial with private data.
- **Keep behaviour portable.** Open protocols can let compatible apps exchange records. Running the rules requires compatible software and configuration. Cells uses the [MIT License](../LICENSE). We intend to support self-hosting and a choice of providers. An independent hosting guide, authentication, migrations and recovery still need work.
- **Reserve custom code for what the built-in actions cannot express.** Possible extensions include integrations, specialised calculations and custom views. We still need to learn which rules people want to express themselves.

Google Sheets and Calendar illustrate the kinds of connections people should be able to swap. Publishing a record makes it available to other tools with access. Recipients can retain copies they already made after access ends.

## Open decisions

- How can someone build on a shared record while keeping their own calculations and assumptions?
- Which changes should flow automatically, which need approval, and when should someone keep a fixed version?
- How can people see who will be affected before they change a rule?
- What would convince a team that it can move its data, history and rules to another host? Who pays to maintain that option?

The [hypothesis register](discovery/hypotheses.csv) links these questions to proposed experiments.
