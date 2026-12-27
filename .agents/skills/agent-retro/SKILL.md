---
name: agent-retro
description: Facilitate a retrospective with the agents and BB threads that worked on a project change. Run four ORID rounds, share the synthesis after each round, and prioritise proposed improvements with the human.
---

# Agent retro

Use the completed work to improve the agents’ working environment so they can achieve the project’s goals with clean, simple, robust code, fast and thorough tests, and a great user experience. Look for what to preserve as well as what to change. Discuss conditions people and agents can improve, such as tools, feedback, instructions and handoffs.

## Set up the conversation

- Identify the change, the work period and the project goals. Read the relevant plan, diff or PR, and available test and UX evidence. Find every agent or BB thread that contributed, including reviewers, testers and nested delegates. Use the collaboration roster and the change’s handoffs. In BB, follow the parent-thread links with `bb thread list --parent-thread <id> --include-archived --json` and check named collaborators elsewhere in the project. Include the facilitator’s own observations where relevant.
- Message existing participants as authorised by the user’s retro request. Deduplicate agents represented both in BB and in the collaboration roster. Use collaboration messages and follow-ups for existing agents. In BB, use `bb thread tell <id> --mode queue --message-file -` for busy threads and `--mode auto` for idle threads. Keep the message scoped to this change. If a participant cannot be reached, record the gap and use their existing reports only as historical evidence.
- Use the [retro record template](references/retro-record.md) for one shared record. For a numbered iteration, save it as `retro.md` alongside `design.md` and `plan.md` in the [existing iteration folder](../brainstorming/iteration-design.md#files-for-a-numbered-iteration). For other work, keep the record in the discussion or alongside the change.
- Share the record’s location with participants and include the relevant summary in messages so that participants in different checkouts can read it.

## Run the four ORID rounds

Ask the current round’s question of **each** participant. Tag the request and replies with the change and round so earlier reports and replies stay distinguishable. Allow time for participants to answer, and inspect their replies before advancing. A BB thread going idle is a cue to read its log for the matching reply. Check delivery before following up on a missing reply. If a participant stays unavailable, mark their contribution missing for that round.

After **every** round, collate the replies, write a concise synthesis in the shared record and send that synthesis to all reachable participants. Preserve material disagreements and link or identify the evidence behind important observations. Include the previous round’s synthesis with the next question when practical. Let participants correct the record, and carry any material correction into subsequent rounds. Send the Decisions synthesis even though there is no next agent question.

1. **Objective.** “What happened? What stood out?” Gather observations about the work, including useful practices, failed attempts and noteworthy handoffs. Ask for a concrete example, artifact or timing where available. Capture differing accounts and any gap in the evidence.
2. **Reflective.** “How did that feel? What surprised, energized, or frustrated you?” Invite first-hand impressions of doing the work. Keep each reaction tied to the moment or condition the participant described. Use reported reactions when summarising a participant’s experience.
3. **Interpretive.** “What does this mean? Why do you think it played out that way? What did we learn?” Connect what happened and what participants reported to plausible explanations. Mark uncertainty and competing explanations. Identify the working conditions that helped or hindered the project’s goals.
4. **Decisions.** “What could we try next that would improve the way we work?” Ask participants to propose small changes to their environment and say how they would judge whether each helped. Consolidate overlapping ideas and share the resulting proposals as the final round’s synthesis.

## Prioritise with the human

Shortlist **3–5 proposed actions** grounded in the conversation. If the replies yield too few distinct ideas, ask a focused follow-up about the best-evidenced issues. Give every action a short title and **exactly two sentences** of explanation. The first names the observed problem and its impact. The second describes what to try and how it would address the problem.

Review the shortlist with the human. Suggest an order based on expected benefit for this project, strength of evidence and effort, then ask which to try first and what to defer. Record their agreed order and any owner or follow-up check they choose. While awaiting their input, keep the choices marked as proposed. Share the updated record with participants once the human decides. Treat starting the selected actions as a separate request.

The four rounds adapt the Institute of Cultural Affairs’ [Focused Conversation Method](https://ica-associates.ca/news/expanded-descriptions-of-the-top-focused-conversation-method/) for an asynchronous software delivery retro.
