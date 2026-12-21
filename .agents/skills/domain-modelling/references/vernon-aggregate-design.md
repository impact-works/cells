# Vaughn Vernon · Aggregate design

Use a concrete business rule to choose a consistency boundary. Describe the condition that must hold immediately after an accepted change and the decisions that can break it. Run two commands from the same starting state in thought. If both could pass individually but their combined outcome breaks the rule, show how the boundary makes one decision wait, fail or reconsider. Conversely, if unrelated valid edits would compete for the same aggregate version, look for a smaller boundary. [Vernon, *Effective Aggregate Design*, Part I](https://www.dddcommunity.org/wp-content/uploads/files/pdf_articles/Vernon_2011_1.pdf)

## Working across boundaries

Prefer references by identity between aggregates, and use one aggregate instance per transaction as the starting point. Find out who is responsible for the next step and when they need to rely on it. When another person or process can finish the work later, describe what is true in the interim, what triggers the next command, and how failure or a duplicate is handled. When the business requires immediate consistency, show who enforces it and why that mechanism can see concurrent changes. [Vernon, Part II](https://www.dddcommunity.org/wp-content/uploads/files/pdf_articles/Vernon_2011_2.pdf)

## Compare with a counterexample

Vernon revisits an aggregate when a new example changes what must be kept consistent. Compare candidate boundaries on the same example and carry the trade-off into the design. [Vernon, Part III](https://www.dddcommunity.org/wp-content/uploads/files/pdf_articles/Vernon_2011_3.pdf)

**Illustrative Cells choice.** The [worked unlink example](unlink-records.md) could use one Link aggregate per relationship and pair. That boundary can prevent two active Links for the same pair. If the business instead requires a student to have at most one primary contact, two commands choosing different contacts would target different Link streams. Compare a boundary keyed by the student and primary-contact relationship with any other mechanism that can enforce that rule under concurrent writes. The example introduces a hypothetical rule for testing the boundary.
