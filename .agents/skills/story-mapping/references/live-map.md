# Draw the evolving map

In BB, redraw the [current story map](../../../../docs/story-map.yaml) in the final reply as one self-contained GenUI `app` block. Embed the map data, HTML, CSS and JavaScript. Keep the renderer and generated files out of the repository.

## Read across a slice

Use one scrollable table with a sticky dark green header and a sticky **Outcome** column on the left. Give each activity a column in YAML order. Keep each slice on one horizontal row, even on narrow screens.

- Lead with the slice title and a short outcome in the user’s words. Preserve proposed and deferred labels. If the outcome is unclear, flag it for discussion. Put unsliced candidates in an Unassigned row.
- Match `stories` by exact activity name. Stack cards in source order, aligned at the top. Keep every empty cell. A blank means this slice adds nothing at that step. Show open questions separately.
- Use compact, rounded cards with a coloured top edge matching the row label. Try mint for working slices, amber for proposals and lavender for deferred or unassigned stories. Show each `story` with its `examples` badges, such as blue Wildflower and gold 606.

## Show what’s delivered

Read each card’s `delivered` list independently of its slice. Show **✓ Delivered** with every iteration number, keeping leading zeros, or **Open** if the list is absent or empty. Show any `scope` on the card. For example, the proposed first iteration includes both **Edit a record by hand** (✓ Delivered 005, Name only) and **Add a Field** (Open).

Above the table, offer highlights by delivery and example, with all stories shown by default. Dim cards that fail either selection. Keep every card in place so row heights, column widths and gaps stay fixed.

On other hosts, use an inline grid or HTML table if available, otherwise a Markdown table. Preserve the same axes, empty cells and text labels. See the [illustrated library example](patton-story-mapping.md).
