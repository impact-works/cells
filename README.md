# Cells · Social data

**Discovery handover · 17 December 2026**  
**Decision to make** — Is keeping information connected across people’s tools valuable enough for a team to replace a step it relies on today?

Open [START-HERE.html](START-HERE.html) after unzipping for a visual guide. If you are an agent, read [AGENTS.md](AGENTS.md) next. All the written research is also available as plain text or CSV. No ChatGPT session required.

## The five-minute briefing

Someone has made a spreadsheet useful enough that somebody else now depends on it. A supplier changes a delivery date. The workshop needs to plan immediately. A customer should only see a revised pickup date once someone has approved it. Can the supplier update once, keep their own tools and let the other two act on the right information?

A better form might solve this. **The crucial moment is the second correction.** If the recipient chooses to stay connected and stops retyping the date, we have a reason to pursue social data. If they keep the approved snapshot, find out why.

- **Direction.** Make it as easy to create and change an information system as it is to edit a spreadsheet. Keep control over what you share, who can change it and who runs it.
- **Best lead.** Recruit a spreadsheet or app builder facing a first handoff, the person accountable for the outcome and the person on the other end. Sometimes two of these are the same person.
- **Evidence.** 34 selected public accounts from 29 discussions or articles and five background studies. Nine accounts describe working alternatives. The pack contains no original customer interviews, conversion results, live deployments of the product with customers or evidence of paid demand.
- **Next move.** Reconstruct six recent handoffs. Ask the other person at three organisations independently. Seek two pairs willing to return with a specific workflow. Use made-up records to rehearse the change. Only a later observed change in routine counts as switching.

## Read in this order

| If you need to… | Start here | Then look at… |
|---|---|---|
| Understand the business bet | [Lean Canvas](strategy/lean-canvas.md) | [Founder decisions and open questions](strategy/context.md) |
| Know who to talk to | [Persona changes](research/personas-and-evidence.md) | [Research memo](research/discovery-memo.md) |
| Challenge the evidence | [Searchable story cards](research/story-library.html) | [34 rows with sources and caveats](research/stories.csv) |
| Choose the next test | [Hypotheses by risk](discovery/hypotheses.csv) | [Experiment plan](discovery/experiments.md) and [interview guide](discovery/interview-guide.md) |
| Pick a message | [Original vision](strategy/founding-vision.md) | [21 benefit hypotheses](strategy/benefit-ideas.md) |
| See the actual work | [Offline landing page](landing-page/preview.html) | [Landing page source guide](landing-page/README.md) and [local prototype](prototype/README.md) |
| Run a working session | [How to hand over the research](discovery/working-session.md) | [Learning log](discovery/learning-log.md) |

## Run locally

Open the HTML files directly in a browser. For the editable site and room demo, use Node.js 24 and npm. No package downloads or credentials are needed. Run each block from the unpacked folder in a separate terminal.

```sh
cd landing-page
npm test
npm run dev
```

Open [the local landing page](http://127.0.0.1:5173/?preview=social). The offline HTML has no collection and the local server uses a temporary database. The source includes the signup code. The private hosted site and its data remain separate.

```sh
cd prototype
node --test
node server.js
```

Open [the local room register](http://127.0.0.1:6060/). Use fictional data only. The local server is unauthenticated. The prototype is independent of the landing page. Neither proves production readiness.

## About this snapshot

The [private landing page](https://cells-social-data.happy-mochi-2967.chatgpt.site/) was at version 11, source commit `a00699eb9931c001b42394feb3177589ba85a9f6`. The portable build keeps the page source and artwork and removes the hosted deployment configuration. No mailing list, data exports from private spreadsheets, credentials or Git history are included. The research memo, story library, founding vision and benefit collection are original snapshots with shorter filenames. The later synthesis, canvas, test proposals and agent instructions are new. Use relative file paths. The HTML guide is a snapshot of those files on the handover date.

## Keep the handover current

Append findings to the learning log. Preserve the distinction between a reported problem and a measured switch. Maintain stable story and hypothesis IDs. You can work entirely in Markdown and CSV.

The visual guide is a convenience copy. To rebuild it after editing existing documents, use Python 3 with lxml and Pandoc 3 on your path. Run `python3 tools/rebuild-guide.py` from this directory. Edit the script’s opening summary, date, navigation and counts when the decision or inventory changes. Those build tools are optional for reading, working with agents and running the two Node projects.
