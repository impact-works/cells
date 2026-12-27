# Dynamic Consistency Boundaries (DCB)

In an event-sourced system, the application reads past events to decide whether to accept a change. What if someone else writes an event before the application saves its decision? With [Dynamic Consistency Boundaries](https://dcb.events/), each decision has a query that identifies the events that could change the answer. The event store can reject the write if any of those events arrived in the meantime.

## Example · Booking a music lesson

A school offers lessons in fixed time slots. Each lesson needs a free teacher and a free studio. Checking the studio’s booking history alone could leave a teacher booked in two places at once.

Suppose Jo wants to teach in Studio 2 on Monday at 10. Each `LessonBooked` or `LessonCancelled` event carries tags identifying the teacher, studio and slot. Read events of those two types that match **either** of these pairs of tags.

- Jo and Monday at 10
- Studio 2 and Monday at 10

Replay the bookings and cancellations in order. At position 42 in the event store, both Jo and Studio 2 are free. Ask the store to append one `LessonBooked` event tagged with all three details, provided nothing matching the query has appeared after 42.

- At 43, Lee books Studio 1 for the same slot. Jo’s booking can still go ahead.
- At 44, before Jo’s booking is saved, Pat books Studio 2 for that slot. The store rejects Jo’s write. The application reads again and can offer Jo another studio.

The query and the position form an **append condition**. The query says what matters and the position says how far the read got. The [DCB specification](https://dcb.events/specification/#append-condition) also allows a query without a position, in which case a match anywhere in the history blocks the write.

## What can go wrong?

The store must check the condition and save the event in one atomic operation. A separate check leaves time for another booking to slip through. Every writer must supply the right tags. A missing teacher tag could allow a double booking, while a query covering every studio would force retries for unrelated lessons.
