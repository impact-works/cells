# Worked example · Unlink records

This fictional example takes one proposed model through the [Cells rule for unlinking](../../../../docs/domain-model.md#example--one-link-two-ways-to-edit-it). A coordinator removes Jo from Sam’s Parents field. Jo’s Students field also loses Sam, and both records remain available.

## One Link and one decision

- **Boundary.** Suppose a Link has a stream identified by its relationship definition and the two Record IDs in their respective roles. Both ends refer to the same identity. This boundary can enforce at most one active Link for that relationship and pair. A rule such as “a student can have only one primary contact” spans pairs and would need a boundary or coordination mechanism that can enforce that rule.
- **Before.** The Link exists. Its stream contains a `RecordsLinked` event with the relationship and endpoint IDs. The Sam and Jo Records have their own identities and data.
- **Command.** `UnlinkRecords` addresses the Link by the same relationship and Record IDs from either end. Resolve the acting coordinator and check their authority in the application. A name on screen serves as a label for a Record ID.
- **Decision.** An authorised command against the active Link produces `RecordsUnlinked` with the relationship and endpoint IDs. In this proposal, an authorised command against the same inactive Link reports that it is already absent and appends nothing. An unauthorised command is rejected. If both ends submit a command at once, an append against an outdated stream version cannot commit. On retry, decide from the newer state. If the pair can be linked again between attempts, agree whether a retry still targets the same occurrence.
- **After applying the event.** The Link is inactive. The read model removes the relationship from both directions. Sam, Jo and any other Links keep their identities and data. A projection rebuild arrives at the same result from the recorded history.

## Check the outcome

In a domain test, start from the earlier `RecordsLinked` event and assert that the first command produces `RecordsUnlinked` and that applying it makes the Link inactive. Decide again from the resulting history and verify the agreed no-op. In the application scenario, unlink from Sam’s side and read both Records through the query interface. Check both directions and confirm both Records still exist. A second scenario can exercise the command from Jo’s side if that entry point is in scope.

See [Eric Evans on aggregates and domain events](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) for the consistency boundary and [Emmett’s command handler documentation](https://event-driven-io.github.io/emmett/api-reference/commandhandler.html) for rebuilding state and checking the stream version on append.
