# Cells landing page

**20 December 2026** · Social data · public preview

Open [preview.html](preview.html) or [pricing.html](pricing.html) directly in a browser. Keep the two files together for navigation. Each embeds its own artwork and fonts. On the pricing page, drag the slider or type a private record count to see the monthly estimate and matching tier. The slider uses larger steps at higher counts. Typed counts stay exact. Change the Nelson date to update the fictional Westward Gig Guide and matching illustrated listings. Change Calgary’s date to see what happens to a show on hold. Try switching between Grid and Calendar. The offline version disables analytics, local storage and signup submission. It has no connection to the original site. Entering any email shows the follow-up questions without sending anything. To compare the delegation introduction, append `?preview=delegate` to its address.

“How it works” takes you to the three benefits below the hero. “Examples” skips to the four stories. On narrow screens and devices with a coarse pointer, scroll past the tour, benefits and stories. The layers should move in both directions as you scroll. Enable reduced motion to check that the illustrations stay still. On wider screens with a mouse, move the pointer over the illustrations.

## GitHub Pages

[Open the hosted preview](https://impact-works.github.io/cells/). The homepage and [pricing page](https://impact-works.github.io/cells/pricing.html) use the offline exports with homepage links adjusted for Pages, so the tour demo works without tracking or email collection. Add `?preview=delegate` to see the delegation introduction.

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

The server binds to [127.0.0.1:5173](http://127.0.0.1:5173/). Stop it with Ctrl+C. If that port is busy, use `npm run dev -- --port 5174`. Refresh the browser after editing a source file. Run `npm run preview` to regenerate both offline HTML files. The test command regenerates it too.

The server uses a new in-memory SQLite database on every start. Test with fictional addresses. **Stopping the server discards every submission.** Your browser can retain its random ID and test assignment after a restart. No automatic emails are sent.

| Local path | What to expect |
| --- | --- |
| [/pricing.html?preview=social](http://127.0.0.1:5173/pricing.html?preview=social) | Private record calculator. No counts are sent to the server. Tracking and signup submission disabled. |
| [/?preview=social](http://127.0.0.1:5173/?preview=social) | Social introduction. Tracking and signup submission disabled. |
| [/?preview=delegate](http://127.0.0.1:5173/?preview=delegate) | Delegation introduction with the same preview protections. Submitting the form shows the follow-up questions. |
| [/](http://127.0.0.1:5173/) | Social copy shown to direct visitors. Records local test events and signups under `direct`. |
| [/?test=switch&utm_source=local](http://127.0.0.1:5173/?test=switch&utm_source=local) | Randomised comparison. Local test events and signups enabled. |

## What the page can teach us

This comparison targets community groups and public research teams through outreach. The [vision](../docs/VISION.md) is broader.

- **Social** leads with “Spreadsheets with a social life.” The demo shows how another group could use a shared value in its own tool.
- **Delegation** leads with “Share the job, not the whole sheet.” People update their own details within limits set by the maintainer.

Only the headline varies. Both arms show the same development status, demo, three benefits, four fictional examples, portability plans, pricing page, form and follow-up. The comparison measures interest in each invitation. See [E0](../docs/discovery/experiments.md) for the decision rules.

Visitors first enter an email. They can then answer four optional questions: their role, a one-line description of the system, who else updates or relies on it, and whether they would spend 30 minutes on a call. The first set of answers for a signup is kept, with a timestamp. A call offer means someone should email them to arrange it. These are candidates for [E1](../docs/discovery/experiments.md). Record that they have seen the page. Stated interest and a call offer are still not a switch. To observe a switch, follow up with a real handoff and check what the team stops doing.

Each story ends with the same “Sound familiar? Get early access” link. Clicking it sets a per-story flag, and a signup records the last call to action clicked, including links in the nav, hero and FAQ. The pricing page’s main and FAQ links use the source `pricing`. Links between pages preserve the campaign and preview query string. Stories appear in a fixed order, so earlier stories are seen by more people. Compare clicks per visitor who saw each story.

- Assignment is 50/50 on a first campaign visit, stored under `cells_interest_v6_trial`. Direct visits use a separate key. Version 6 separates these introductions from earlier copy. Use a fresh source label and date window too, since the database doesn’t store the key version. A new source label alone does not reassign a previous campaign visitor. Shared devices, multiple browsers, storage resets and repeated campaigns can distort the result. Use a fresh experiment key before a new independent test.
- Use one campaign URL for both arms and a non-personal source label of up to 50 ASCII letters, numbers, hyphens or underscores. The browser keeps the first source. The labels do not identify people.
- `interest_visitors` stores one row per browser ID, including first visit time, source, arm, form activity, story views and story CTA clicks. A story flag means at least 32% of the section intersected the viewport while visible. `tour` records interaction with the sample, without the selected date. Several flags from older versions are dormant.
- `interest` stores one row per normalised email with the CTA that led to it and any follow-up answers. The workflow description is free text. Treat it as personal data even though the form asks people to leave out names and private details. `switching_from` and `interest_totals` belong to the earlier version and are no longer written.

For an authorised database, [scripts/cohort.sql](scripts/cohort.sql) reports signups, roles, call offers and “just curious” answers by arm without email addresses. Rates divide by distinct first-visit browser IDs. Each browser counts once even if it submits multiple emails. A missing arm has no observations.

[scripts/stories.sql](scripts/stories.sql) reports campaign views, clicks and attributed signups in the current story order. It excludes direct traffic. The click rate counts only viewers who also clicked. Raw clicks can include browsers with no observed view. Story flags have no event timestamps, so take the snapshot at close.

Bind `@source`, `@since` and `@until` using the instructions in the files. Late entrants get less time to sign up. Retain a dated snapshot and decide the observation window before launch.

## Files and boundaries

| Path | Role |
| --- | --- |
| [worker/page.html](worker/page.html), [worker/home.html](worker/home.html), [worker/stories.html](worker/stories.html) | Introductions, four illustrated stories, questions, signup and follow-up copy |
| [worker/benefits.html](worker/benefits.html), [worker/benefits.css](worker/benefits.css) | Three illustrated benefits shared by both introductions |
| [worker/pricing.html](worker/pricing.html), [worker/pricing.css](worker/pricing.css), [worker/pricing.js](worker/pricing.js) | Pricing page, sample record and calculator. The table supplies the thresholds and prices. |
| [worker/site.css](worker/site.css), [worker/examples.css](worker/examples.css), [worker/stories.css](worker/stories.css) | Layout, responsive styling and motion |
| [worker/icon.svg](worker/icon.svg), [worker/OFL.txt](worker/OFL.txt) | Four-colour symbol and the DM Sans font licence |
| [worker/main.js](worker/main.js), [worker/demo.js](worker/demo.js), [worker/backend.js](worker/backend.js) | Tour interaction, event tracking and signup handlers |
| [drizzle/](drizzle/) | Schema migrations in filename order. The `interest` tables are current, extended by `0005_followup.sql` and `0006_directory.sql`. The directory has its own view and click flags. Budget flags remain historical. Earlier tables preserve schema history. |
| [scripts/](scripts/) | Build, offline export, local development, validation, tests, cohort and story queries |

The demo changes sample data in the browser. Cross-app publishing, private editing, linked research tools, portability and self-hosting describe product intentions. The proposed monthly hosting price per group is US$0 up to 1,000 private records, $15 up to 25,000, $35 up to 250,000 and $79 up to 1,000,000. Larger groups see an invitation to talk. A row with one or more private fields counts once. Fully public records and collaborators are free. The landing page does not implement those services. Cells uses the [MIT License](../LICENSE). The DM Sans fonts use the [SIL Open Font License](worker/OFL.txt).

The build generates `worker/index.js` and `dist/` locally. When changing the site, commit the regenerated `preview.html` and `pricing.html` alongside the source.

The build produces a worker with a `default.fetch(request, env)` handler. A real deployment needs a compatible runtime, a persistent `env.DB` binding with prepared statements and batch operations, and the supplied migrations. Before publishing, set the canonical social image URL, confirm permissions and data retention, review privacy copy and product claims, and test the intended campaign. There is no public results endpoint or deployment step for the backend.
