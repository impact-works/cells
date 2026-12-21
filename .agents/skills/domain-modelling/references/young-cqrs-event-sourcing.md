# Greg Young and Memba · CQRS and event sourcing

CQRS gives reads and changes separate models. Event sourcing stores the facts from which the write model can be reconstructed. Cells uses both through [Emmett](../../../../docs/adrs/0003-use-emmett.md). Model the intent in the command, check the rule against state rebuilt from the stream, and append accepted events against the version the decision used. Shape the read model around the caller’s question and be explicit about when it reflects the committed change. [Young, *CQRS Documents*](https://cqrs.wordpress.com/wp-content/uploads/2010/11/cqrs_documents.pdf). [Emmett command handler](https://event-driven-io.github.io/emmett/api-reference/commandhandler.html). [Memba’s CQRS reference](https://github.com/mattwynne/memba/blob/6bb9f852a359af87e6bb2f50662f8a44e04c9d82/docs/reference/cqrs.md)

## Keep recorded meaning through a change

Read old events as the facts they recorded at the time. Translate an old shape on read when the new representation can preserve its meaning. Introduce a distinct event for a distinct fact. Use a corrective event when the domain needs to record a correction. Keep an external contract separate when its audience, detail or rate of change differs from the internal model. [Young, “Basic Type Based Versioning”](https://leanpub.com/read/esversioning/leanpub-auto-basic-type-based-versioning), [“Whoops, I Did It Again”](https://leanpub.com/read/esversioning/leanpub-auto-whoops-i-did-it-again), [“Internal vs External Models”](https://leanpub.com/read/esversioning/leanpub-auto-internal-vs-external-models)

If a boundary moves, trace which existing streams supply the new owner’s state. Decide when command routing changes, how competing writes during the transition are handled, and how projections switch to the new history. Verify the resulting state and observations at the same point in history. [Young, “Copy and Replace”, especially “Changing Stream Boundaries on a Running System”](https://leanpub.com/read/esversioning/leanpub-auto-copy-and-replace)

## Test the next command against old history

Memba’s backfill guidance asks whether a future command needs a value that a migration adds to a projection. If it is derived, make the derivation reproducible from the original facts. If it is a new domain fact, give it an explicit place in the write model and its history. Exercise a representative old stream followed by the new command, and check the result of both projection rebuild and incremental processing. [Memba’s event-sourcing reference](https://github.com/mattwynne/memba/blob/6bb9f852a359af87e6bb2f50662f8a44e04c9d82/docs/reference/event-sourcing.md#projection-backfills-and-historical-compatibility)

**Illustrative Cells case.** Suppose old Table streams contain no Primary field ID. A projection backfill could display a default field while a rename command still cannot resolve its identity from the stream. Establish whether that identity is reproducible from the old facts. If it must be allocated now, model how it is introduced durably and how a subsequent rename uses it.

## Follow through on external effects

Memba’s design review describes a mail operation that could fail after its events were committed. In a Cells publication example, distinguish the committed decision, the local projection and the external outcome. Say what the user sees at each point, what evidence confirms that the remote data is readable, and what a retry does after partial completion. Keep projection replay free of external publishing. Cells’ published AT Protocol records use the approved View output. Its event history stays private. [Memba’s design review](https://github.com/mattwynne/memba/blob/6bb9f852a359af87e6bb2f50662f8a44e04c9d82/docs/problems/2026-06-17-cqrs-event-sourcing-design-drift.md). [Cells’ Emmett decision](../../../../docs/adrs/0003-use-emmett.md)

For a collaborative model outline that includes lifecycle, temporal examples and changes from the existing model, see [Memba’s domain-modelling skill](https://github.com/mattwynne/memba/blob/6bb9f852a359af87e6bb2f50662f8a44e04c9d82/.pi/skills/domain-modelling/SKILL.md).
