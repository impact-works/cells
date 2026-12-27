# Draw the evolving map

In BB, use a generative UI block in the turn-ending reply. Display the backbone left to right and assign one column to each step. Use a row for each slice with its outcome at the left. Each cell holds the stories for that step in that slice. Keep the same columns across every slice, including steps with no stories in a slice. Before slicing, put candidates in an Unassigned row. Mark proposed slices and steps, and show open questions beside the map without treating them as stories.

With BB GenUI, use `Card` and `Table`. Stack multiple story cards within a cell. Show delivery iteration numbers and scope where recorded. Redraw the whole map from the [Cells story map](../../../../docs/story-map.yaml) and the current conversation each time, keeping unchanged cards in place. For a wide map, split the view into contiguous groups of steps and repeat the slice labels in every group. Validate the block with `check_ui` when available.

The [illustrated library example](patton-story-mapping.md) shows the same map as a static image.

```ui
Card("Borrow a library book", [
  Table(["Slice", "Find a book", "Get the book", "Return the book"], [
    [Text("**First release · proposed**\n\nBorrow and return an available book"), Text("Search by title"), Stack([Text("Borrow an available copy"), Text("See the due date")]), Text("Return a borrowed copy")],
    [Text("**Later · proposed**\n\nGet a book when all copies are out"), "—", Text("Place a hold"), "—"],
    [Text("**Unassigned**"), Text("Browse by genre"), "—", "—"]
  ])
])
```

If the host offers another generative UI renderer, use its table or grid with the same axes. In BB with inline-vis only, use a simple HTML table. If the host has no inline renderer, use a Markdown table with the same layout.
