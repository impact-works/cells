# Cells landing page

**17 December 2026** · Social data · private working copy

Open [preview.html](preview.html) directly in a browser. The file includes all artwork and fonts. Changing a tour date updates the crew calendar and the matching illustrated listings. Try switching between Grid and Calendar. The offline version disables analytics, local storage and signup submission. It has no connection to the original site. To compare the other introduction, append `?preview=general` to its address.

## GitHub Pages

[Open the hosted preview](https://impact-works.github.io/cells/). It uses the same standalone HTML as the offline preview, so the tour demo works without tracking or email collection. Add `?preview=general` to see the other introduction.

The [Pages workflow](../.github/workflows/pages.yml) runs `npm test` and publishes the regenerated preview when landing page files change on `main`. GitHub Pages does not run the signup backend.

## Run the full page locally

From the repository root, use Node.js 24 with npm. There are no package dependencies to install.

```sh
cd landing-page
npm test
npm run build
npm run validate
npm run dev
```

The server binds to [127.0.0.1:5173](http://127.0.0.1:5173/). Stop it with Ctrl+C. If that port is busy, use `npm run dev -- --port 5174`. Refresh the browser after editing a source file. Run `npm run preview` to regenerate the single offline HTML file. The test command regenerates it too.

The server uses a new in-memory SQLite database on every start. Test with fictional addresses. **Stopping the server discards every submission.** Your browser can retain its random ID and test assignment after a restart. No automatic emails are sent.

| Local path | What to expect |
| --- | --- |
| [/?preview=social](http://127.0.0.1:5173/?preview=social) | Social introduction. Tracking and signup submission disabled. |
| [/?preview=general](http://127.0.0.1:5173/?preview=general) | General introduction with the same preview protections. |
| [/](http://127.0.0.1:5173/) | Social copy shown to direct visitors. Records local test events and signups under `direct`. |
| [/?test=switch&utm_source=local](http://127.0.0.1:5173/?test=switch&utm_source=local) | Randomised comparison. Local test events and signups enabled. |

## What the page can teach us

The social introduction promises that a shared cell can keep others up to date in their own tools. The general introduction emphasises a spreadsheet people can adapt to their work. Both show the same stories, ownership promise, AI example and signup form. The comparison measures the effect of changing **the introduction**. Both the headline and paragraph vary. Neither arm isolates a particular feature.

Visitors first enter an email, then optionally name a tool they would consider switching from. “Another tool” counts as a selection. “Just curious” and a skipped question are separate outcomes. A selection indicates stated interest. To observe a switch, follow up with a real handoff and check what the team stops doing.

- Assignment is 50/50 on a first campaign visit, stored under `cells_interest_v2_trial`. Direct visits use a separate key. A new source label alone does not reassign a previous campaign visitor. Shared devices, multiple browsers, storage resets and repeated campaigns can distort the result. Use a fresh experiment key before a new independent test.
- Use one campaign URL for both arms and a non-personal source label of up to 50 ASCII letters, numbers, hyphens or underscores. The browser keeps the first source. The labels do not identify people.
- `interest_visitors` stores one row per browser ID, including first visit time, source, arm, CTA and form activity. A story flag means at least 32% of the section intersected the viewport while visible. Order affects exposure. `tour` records interaction with the sample, without the selected date. Several flags from older versions are dormant.
- `interest` stores one row per normalised email. The first successful request controls the optional answer. `interest_totals` mixes unique email counts with browser counts across all sources and dates. It is unsuitable for a fresh, visitor-level comparison.

For an authorised database, [scripts/cohort.sql](scripts/cohort.sql) returns counts and percentages by arm without email addresses. Bind `@source`, `@since` and `@until` using the instructions in the file. Both rates divide by distinct first-visit browser IDs in that arm. Each browser counts once even if it submits multiple emails. A named tool takes priority over a curiosity response. A missing arm has no observations. This is a time-window snapshot. Late entrants get less time to sign up and optional answers lack timestamps. Retain a dated snapshot and decide the observation window before launch.

## Files and boundaries

| Path | Role |
| --- | --- |
| [worker/page.html](worker/page.html), [worker/stories.html](worker/stories.html) | Introductions, four illustrated stories, questions and signup copy |
| [worker/site.css](worker/site.css), [worker/examples.css](worker/examples.css), [worker/stories.css](worker/stories.css) | Layout, responsive styling and motion |
| [worker/icon.svg](worker/icon.svg), [worker/OFL.txt](worker/OFL.txt) | Four-colour symbol and the DM Sans font licence |
| [worker/main.js](worker/main.js), [worker/backend.js](worker/backend.js) | Tour interaction, event tracking and signup handlers |
| [drizzle/](drizzle/) | Schema migrations in filename order. The `interest` tables are current. Earlier tables preserve schema history. |
| [scripts/](scripts/) | Build, offline export, local development, validation, tests and cohort query |

The case studies use illustrative figures. Google connections, cross-app sharing, approval rules, research remixing, AI and self-hosting describe product intentions. The landing page does not implement those services. Cells uses the [MIT License](../LICENSE). The DM Sans fonts use the [SIL Open Font License](worker/OFL.txt).

The build generates `worker/index.js` and `dist/` locally. When changing the site, commit the regenerated `preview.html` alongside the source.

The build produces a worker with a `default.fetch(request, env)` handler. A real deployment needs a compatible runtime, a persistent `env.DB` binding with prepared statements and batch operations, and the supplied migrations. Before publishing, set the canonical social image URL, confirm permissions and data retention, review privacy copy and product claims, and test the intended campaign. There is no public results endpoint or deployment step for the backend.
