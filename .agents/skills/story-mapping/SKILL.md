---
name: story-mapping
description: Facilitate Jeff Patton-style user story mapping. Walk a user journey, revise the Cells story map in YAML, show it in generative UI and slice it by outcome.
---

# Story mapping

Start with the [Cells story map](../../../docs/story-map.yaml). Use the conversation, research and backlog material to understand what people do and what will help them succeed. Label inferred steps and unconfirmed priorities as proposals.

## Build the map together

1. **Frame the story.** Establish whose experience matters, what triggers the journey, and how that person knows they succeeded. Scope the map to that journey, which may cover one feature. Ask a focused question when the answer could change the map, and draw a provisional map when the context gives you enough to start.
2. **Walk the backbone.** Tell a typical story from start to finish in the user's words. Across the top, use short verb phrases at a similar level of detail for what people do. Group related steps under activities where that makes a longer journey easier to read. Include relevant handoffs and work outside the software.
3. **Add detail under each step.** Walk the map with the user. Look for missing steps, simpler ways to succeed, alternative paths, and exceptions. Put candidate stories under the step they support. Keep the main narrative readable and record unresolved questions where they arise.
4. **Slice across the journey.** Name the audience and desired outcome for each proposed release. Start with the smallest set of stories that lets those users achieve the first outcome. Retell their journey using only that slice and check for gaps. A walking skeleton can prove the simplest end-to-end path internally before a release is useful to its intended audience. Put later slices below the first and keep undecided stories in an Unassigned row.

At each turn with a material change, redraw the current map in the reply and ask about the next decision if one is needed. Carry forward earlier decisions and unresolved questions. Follow [the generative UI example](references/live-map.md) for layout and renderer fallbacks.

## Name the story at the level of a user capability

Use a short verb and a domain term for something a person can do and see the result of. Know which role needs it and why. A title such as “Create an Organization” can stand on its own on the map when the role and goal are clear. When capturing the story, record the role, action and benefit in plain language.

If two examples exercise the same capability, use one card. Keep names, dates and sample records in the examples. Keep a source or constraint in the title when it defines the capability, as in “Import records from a spreadsheet”. Leave room to discuss the interface and implementation.

Keep later cards brief. When brainstorming selects a story, discuss its scope, note agreed constraints and ask what the person would observe when it works. If the story is too large, look for smaller outcomes people could use and prioritise separately. Carry the selected story and its examples into [BDD discovery](../bdd-discovery/SKILL.md).

Read [Mike Cohn’s guidance on writing user stories](references/cohn-user-stories-applied.md) when a card is hard to name, too broad to select, or hard to distinguish from an example.

## Keep one map in YAML

Edit `docs/story-map.yaml` in place. Keep all cards and proposals there. Use the [numbered iteration folder](../brainstorming/iteration-design.md#files-for-a-numbered-iteration) for the selected stories’ design, plan and verification.

- Keep `activities` in journey order. Under each slice’s `stories`, group cards by the exact activity name. Each card has a `story` title and `examples` labels such as `[Wildflower, '606']`.
- Keep fictional examples, proposed rules and unresolved questions in the top-level `examples`, `rules` and `openQuestions` blocks. Write links relative to `docs/`.
- Leave `delivered` off open cards. When an iteration delivers a capability, add its quoted number to the card’s list, preserving earlier deliveries. For example, `delivered: ['003', '005']` covers automatic updates for new Rooms, then Name edits. Use `scope` to explain limits. Derive delivery from this list alone.
- Parse the YAML and check the affected cards, examples and links. Redraw the map in the conversation and link to the YAML.

See [Jeff Patton’s story mapping method](references/patton-story-mapping.md) for a short reference with an illustrated example and links to Patton’s originals.
