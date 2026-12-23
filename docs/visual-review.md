# Visual review

## Include in the next UI brief

- Name the reference and the details to carry forward. For the first private Table, the reference shows a Database header, a Table strip, a compact grid and a clear selected-cell outline. Use the saved local reference if available. [Supademo’s guide to editing Airtable fields](https://supademo.com/blog/guides/how-to-edit-fields-in-airtable)
- List the states and viewport sizes to capture. Start with the examples below. Name any new states, the fictional data that reaches them and the visible details reviewers should check.
- Put each capture in an existing browser journey where possible. Capture the intended state on the first clean run so reviewers can flag layout and typography issues while changes are still in progress.

## Review the first run

Open `screens/` in the verification run’s evidence. The browser command is `npm run test:browser` and writes PNGs to the absolute directory supplied in `CELLS_SCREENSHOTS`. Use a fresh directory for each run. Keep the reference image and generated captures outside Git.

| State | Captures | What to look for |
| --- | --- | --- |
| Empty home | `desktop-initial-empty-home.png`, `narrow-initial-empty-home.png` | A full-size Organization icon, readable copy and a visible Create Organization action. |
| Home with a Database | `desktop-home-with-data.png`, `narrow-home-with-data.png` | The selected Organization and the Database tile are easy to find. |
| Empty Table | `desktop-empty-table.png`, `narrow-empty-table.png` | The Name Field and Add record action are visible in the grid. |
| Editing and retry | `desktop-editing-draft.png`, `desktop-failed-draft.png`, `narrow-failed-draft.png` | The draft sits in the grid. On failure its text stays visible alongside the error and retry action. |
| Populated grid | `desktop-populated-grid.png`, `narrow-populated-grid.png` | The saved row, record count and selected cell are easy to distinguish. |
| Unavailable Table | `desktop-table-unavailable.png` | The notice and route home are clear. Private names and records are absent. |
| Four Tables at 390 px | `narrow-multi-table.png` | A single horizontal strip. The strip has scrolled to reveal the selected Lift passes tab, and Create Table stays on screen. Earlier tabs can sit offscreen. |
| Long Table label at 390 px | `narrow-long-table-label.png` | The selected label ends in an ellipsis, the strip keeps the same height and Create Table stays visible. |

| Publication summary | `desktop-publication-summary.png`, `narrow-publication-summary.png` | The review names Rooms, NCLT, 606 Arts Space, the Name Field, all three Rooms and future additions. Cancel receives initial focus. Both actions fit at 390 px. |
| Published Rooms | `desktop-publication-published.png`, `narrow-publication-published.png` | The compact grid keeps the Name column and all three Rooms visible. Public is distinct from Published, and the toolbar explains what happens to later additions. |
| Room saved during a delivery interruption | `desktop-publication-update-pending.png`, `narrow-publication-update-pending.png` | Pottery studio is visible as the fourth private save. Public stays visible alongside Update pending and the automatic retry message. |

Desktop captures use 1440 × 900 CSS pixels. Narrow captures use 390 × 844. The Table strip test checks the four links, horizontal overflow, selected-tab visibility, ellipsis and page width.

In the same browser output, find **the empty home renders both locally served DM Sans weights**. Its diagnostics show the fonts Chromium used for the description and heading in the desktop empty-home capture. A pass means every rendered glyph in those samples used `DMSans-Regular` or `DMSans-Bold` respectively, and both WOFF responses returned HTTP 200 from the app’s origin. Check the diagnostics for fallback fonts even when the screenshot looks plausible.

Record any visual issue against the PNG filename and what you saw. If a capture or font result is missing, check where the browser run stopped and mark that state unverified.
