---
name: story-mapping
description: Facilitate Jeff Patton-style user story mapping. Walk a user journey, build and revise a generative UI map, slice it by outcome, and capture selected stories as numbered Markdown files in docs/stories/.
---

# Story mapping

Use the map to build shared understanding of what people do and what will help them succeed. Start from the conversation, an existing map, or supplied research and backlog material. Label inferred steps and unconfirmed priorities as proposals.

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

## Capture selected stories

When the user asks to capture stories, use the active project repository and the cards or slices they selected. A request to capture a slice covers its detailed stories. Leave the backbone, open questions, and other candidates on the map. If the selection is unclear, show the candidate cards and ask which to capture.

- Inspect `docs/stories/` and applicable project conventions before writing. Create the directory if needed. If a card already has a file, reuse it and edit it in place when the user requests an update. Resolve ambiguous matches before writing.
- For each new story, create `docs/stories/nnn-title.md`. Start at `001` for an empty directory, otherwise start after the highest numeric prefix in story filenames. Use at least three digits and a short lowercase, hyphenated title. Create new files without overwriting existing paths and rescan if the allocation conflicts. The number identifies the story and stays with it as priorities, slices, and titles change.
- Use the project's story template if it has one. Otherwise use the structure below. Describe agreed behaviour with concrete examples. Keep known constraints and open questions alongside them. Omit optional sections with no content.
- Verify each written file, then redraw the map with the captured story numbers and link to the files. When a renderer cannot link to the repository, put normal file links next to the map. A capture records scope in Markdown. Treat implementation as a separate request.

```markdown
# Borrow an available copy

A library member can borrow an available copy so they can take the book home.

- Journey step: Get the book
- Slice: Borrow and return an available book

## Acceptance examples

- When a member borrows the last available copy, the copy is recorded on their account and becomes unavailable to other members.

## Open questions

- What should a member see if another person borrows the last copy first?
```

See [Jeff Patton’s story mapping method](references/patton-story-mapping.md) for a short reference with an illustrated example and links to Patton’s originals.
