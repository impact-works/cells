# What we decided and why

**Founder direction, 17 December 2026.** See the [vision](VISION.md) for the ambition and the [persona review](research/2026-12-17-desk-research/personas-and-evidence.md) for how our assumptions compare with public accounts.

## The enduring idea

**Cells** is the working title. **Social data** is the tagline. Someone comfortable with a spreadsheet should be able to build a system that once needed a developer to maintain. Think of the accessibility of Microsoft Access, FileMaker Pro and Rails, with people able to trust updates across different tools.

Start with one handoff. Share a live date, an approved budget figure or research observations. The recipient can use them in their own system. Both people keep control, including the option to move data and behaviour to another host if a vendor changes direction.

## How the idea changed

| Earlier emphasis | Current direction | Why |
| --- | --- | --- |
| Vibe-code apps that read open data | Prioritise entering, correcting and maintaining data together. Keep custom readers possible. | A better view alone leaves people entering changes twice. |
| Design the data model first | Let people define a Field, cutoff or rule as they work. Reveal structure when useful. | Modelling happens in everyday actions. Keep it out of the customer promise. |
| Replace a spreadsheet | Replace one repeated exchange. | Test whether one person can start before partners switch. |
| Sell flexibility | Test whether connected data motivates a switch. | Teams can already configure good forms, filtered views and other software. |
| Lead with AT Protocol | Build on Spaces. Show what choosing tools and hosts enables. | Customers have yet to show which freedoms matter. |
| Build a modelling assistant | Offer a Model Context Protocol (MCP) server for people’s own assistants. Mention AI sparingly. | People and assistants should have the same approved actions. |

## Design choices

- **One domain first.** For example, a room is an entity. A command asks to assign a share. A rule checks the total. An accepted event enters the history that rebuilds the grid. Keep names, properties, descriptions and examples available to maintainers.
- **Make rules feel like editing.** Start with “Parents can change rentals until Friday”. Ask for an example only when ambiguous. H05 tests whether people can define rules as they work.
- **Use [AT Protocol Spaces](https://atproto.com/guides/spaces)** for permissioned records. Each Space controls access to its records. Recipients must get only the records and Fields they may see. Mapping selections to Spaces, revocation, deletion and verification remain open. [Test with fictional records](discovery/experiments.md#e6--can-other-tools-and-hosts-honour-the-rules-h11-h12-h17) before any private-data trial.
- **Keep behaviour portable.** Open protocols can let compatible apps exchange records. Running rules requires compatible software and configuration. Cells uses the [MIT License](../LICENSE). We intend to support self-hosting and provider choice. Independent hosting instructions, authentication, migrations and recovery still need work.
- **Use custom code only where built-in actions fall short.** Examples include integrations, specialised calculations and custom views. Learn which rules people want to express themselves.

Google Sheets and Calendar illustrate interchangeable connections. Publishing lets authorised tools read records. Recipients can keep copies after access ends.

## Open decisions

- How can someone build on shared records while keeping their own assumptions and calculations?
- Which changes should flow automatically, need approval or stay fixed?
- How can people see who a rule change will affect?
- What would convince a team it can move data, history and rules to another host? Who pays to keep that option open?

The [hypothesis register](discovery/hypotheses.csv) links these questions to experiments.
