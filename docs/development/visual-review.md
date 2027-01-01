# Visual review

## Include in the next UI brief

Name the reference and the details to keep. For the first private Table, use the saved local reference or [Supademo’s Airtable guide](https://supademo.com/blog/guides/how-to-edit-fields-in-airtable). Look for the Database header, Table strip, compact grid and selected-cell outline.

Specify each new state, fictional data, viewport and visible checks. Capture it in an existing browser journey where possible. Review the first clean run while changes are still easy.

## Review the first run

In the evidence from `npm run verify`, open the `screens/` directory beside `report.md`. For `npm run test:browser` alone, set `CELLS_SCREENSHOTS` to a fresh absolute directory. Keep references and captures outside Git.

Each filename is `desktop-<state>.png` (1440 × 900 CSS pixels) or `narrow-<state>.png` (390 × 844). Check both unless specified.

| State | Check |
| --- | --- |
| `connect-signed-in` | Client and signed-in identity are clear. Connect and Cancel fit. |
| `connected-assistants` | Connection details, refresh and disconnect actions fit. |
| `initial-empty-home` | Full-size Organization icon, readable copy and visible Create Organization. |
| `home-with-data` | Selected Organization and Database tile stand out. |
| `empty-table` | Name Field and Add record are visible. |
| `editing-draft` (desktop) | Editor sits in the saved row. The count includes the new record. |
| `failed-draft` | Draft text remains visible with the error and retry action. |
| `populated-grid` | Saved row, record count and selected cell are distinct. |
| `table-unavailable` (desktop) | Clear notice and route home. No private names or records. |
| `multi-table` (narrow) | Four links in one horizontal strip, scrolled to show Lift passes. Earlier tabs may sit offscreen. Create Table stays visible. |
| `long-table-label` (narrow) | Selected label ends in an ellipsis. Strip height and page width stay fixed. Create Table stays visible. |
| `publication-summary` | Rooms, NCLT, 606 Arts Space, Name, all three Rooms, future additions, edits and blank Names. Cancel has focus. Both actions fit. |
| `publication-published` | Name and all three Rooms fit. Public and Published are distinct. The toolbar explains automatic updates. |
| `publication-update-pending` | Pottery studio appears fourth. Public, Update pending and automatic retry remain visible. |

Check the browser log for **the empty home renders both locally served DM Sans weights**. The desktop description and heading must use only `DMSans-Regular` and `DMSans-Bold` respectively. Verify both local WOFF responses returned HTTP 200. A screenshot alone can hide fallback fonts.

Report issues by filename and observation. If a capture or font result is missing, check where the run stopped and mark that state unverified.
