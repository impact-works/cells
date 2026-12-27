---
name: writing-documentation
description: Use when writing, reviewing or reorganising the Cells README, guides or knowledge base. Help readers find answers through plain language, progressive disclosure and pyramid summaries.
---

# Writing documentation

Give readers a useful answer wherever they stop. Someone skimming the README should learn the gist. Someone following a link should learn why it matters, how to act or where to check the evidence.

Use `/talking-to-humans` when drafting and reviewing prose. Write as you would explain the subject to a colleague who missed the conversation. Use the [Cells lexicon](../../../docs/lexicon.md) for precise names and explain unfamiliar terms where readers first need them.

## Start with the reader’s question

Find the page a reader would start from and follow the links they would see. Identify what they want to learn or do and where the answer lives. For a wider review, map the questions, entry points, gaps and competing answers before moving files. For an audit, report where readers get stuck and suggest specific fixes.

Choose the shape that fits the question.

- **Trying Cells for the first time?** Walk through one fictional example with a visible result.
- **Getting a task done?** Give prerequisites, steps in order and a way to check success. Put warnings before the action.
- **Looking something up?** Use predictable headings and consistent entries so readers can jump straight to a fact.
- **Understanding a choice?** Lead with the decision, then explain the reasons, trade-offs and alternatives.

Split a page when readers pursuing one goal have to work around another. Keep a short page whole when a heading will do.

## Build a pyramid of answers

Check the detail first, then write from the top down. Each summary should make sense on its own and stay true to the material beneath it.

1. **At the entry point**, answer the broad question in a sentence or two. Group links by what readers want to know. Give the takeaway alongside each link, as the [architecture index](../../../docs/adrs/README.md) does.
2. **On the topic page**, give the answer and its most important qualification in the opening paragraph. Use headings that tell the story when read together. Open each substantial section with its main point.
3. **Where readers want more**, show a concrete example and link directly to the explanation, procedure or evidence. Use descriptive relative links. Let a reader skip straight to the detail.

These levels can fit on one page. Add a separate overview only when it helps someone choose where to go next.

### Example · What becomes public in the Rooms demo?

**Overview.** Publishing Rooms lets anyone who can reach the demo copy current and future Room Names. Tenants stay private.

**What happens if someone edits a Name during approval?** If Cells saves the edit first, the publisher must review a fresh summary. If approval comes first, the saved edit becomes public even if the person started typing while Rooms was private.

**Check the rule.** [Iteration 005](../../../docs/iterations/005-edit-a-cell/design.md#when-publication-and-editing-overlap) explains why the order matters. See the tests for [an edit that expires the preview](../../../packages/application/tests/application.test.ts#L149-L173) and [a save that arrives after approval](../../../packages/acceptance/browser.test.ts#L776).

## Keep the knowledge base trustworthy

Keep general explanations from public sources in [docs/reference](../../../docs/reference), in our own words with links to the originals. Put Cells-specific guidance and ideas in [docs/development](../../../docs/development/README.md) and link to the reference where it helps.

Give each detailed answer one home. When it changes, update the summaries that point to it. Preserve the history in dated research, numbered iterations and decision records. Link from current guidance to the relevant record.

Keep the status of a claim visible even in the shortest summary. Check current behaviour against code and executable examples. Distinguish plans from working features and hypotheses from observations. Follow the [discovery rules](../../../AGENTS.md#product-and-discovery) for sources, IDs and caveats. Use [writing-adrs](../writing-adrs/SKILL.md) for architecture decisions and [domain modelling](../domain-modelling/SKILL.md) for changes to domain rules.

## Check the reader’s path

- Read just the headings and opening sentences. Can you answer the original question without missing a condition that changes the answer?
- Start at the [README](../../../README.md) or the nearest overview. Can you find the detail, then verify the claim or complete the task?
- After a move or rename, check incoming links, relative paths and heading anchors. Confirm that every useful detail still has a home.
