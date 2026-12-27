# Cells landing page

**20 December 2026** · Social data · public preview

Open the [hosted preview](https://impact-works.github.io/cells/) or keep [preview.html](preview.html) and [pricing.html](pricing.html) together and open either file. Both versions embed the artwork and fonts. They skip tracking and local storage. Enter a fictional email to see the follow-up questions. Nothing is sent. Add `?preview=delegate` to see the second headline.

## Try the preview

- Change Nelson’s date. The fictional Westward Gig Guide and illustrated listings follow. Calgary is on hold and stays private. Try the filter in Grid and Calendar.
- Follow **How it works** to the benefits and **Examples** to the stories. Hover over the art, or scroll in both directions on a narrow or touch screen. Reduced motion keeps the art still.
- On [Pricing](https://impact-works.github.io/cells/pricing.html), drag the slider or type a private record count. The steps grow with the count. Typed counts stay exact and local.

These are illustrations. Cross-app publishing, private editing, linked research tools, portability, self-hosting and the [proposed hosting rates](worker/pricing.html) describe product plans. A record with any private field counts once. Public records and collaborators are free.

## Run the full page locally

Use Node.js 24 and npm. The landing page has no package dependencies. From the repository root run

```sh
cd landing-page
npm test
npm run build
npm run validate
npm run dev
```

Refresh after editing [worker/](worker/). Use `npm run dev -- --port 5174` if the default port is busy. **Ctrl+C discards all submissions** from the in-memory SQLite database. The browser may retain its ID and assignment. Use fictional addresses. The server sends no email.

| Local link | Tracking and signup |
| --- | --- |
| [Social](http://127.0.0.1:5173/?preview=social), [delegation](http://127.0.0.1:5173/?preview=delegate) or [pricing](http://127.0.0.1:5173/pricing.html?preview=social) preview | Disabled |
| [Direct](http://127.0.0.1:5173/) | Enabled under `direct`, with social copy |
| [Campaign](http://127.0.0.1:5173/?test=switch&utm_source=local) | Enabled with random assignment |

## What the page can teach us

[E0](../docs/discovery/experiments.md#e0--compare-introductions-in-parallel) compares two headlines for community groups and public research teams. The [vision](../docs/VISION.md) is broader. All other content stays the same.

- **Social** leads with “Spreadsheets with a social life.” Another group can use a shared value in its own tool.
- **Delegation** leads with “Share the job, not the whole sheet.” People can update their details within limits set by the maintainer.

A signup measures interest. People who offer a call need an email to arrange it. For [E1](../docs/discovery/experiments.md#e1--reconstruct-recent-handoffs), note which page they saw and follow a real handoff to learn what the team stops doing.

### Assignment and data

Use one campaign URL with a non-personal `utm_source` of 1–50 ASCII letters, digits, hyphens or underscores. Links preserve the query string. First campaign visits split 50/50. The browser keeps the first source, ID and headline under `cells_interest_v6_trial`. Direct visits use a separate key.

Version 6 separates these headlines from earlier copy. Each independent test needs a fresh assignment key, source and date window. The database omits key versions, and changing the source alone keeps prior assignments. Shared devices, multiple browsers, resets and repeated campaigns can skew results.

- `interest_visitors` holds one row per browser ID with first visit time, source, arm, form activity and story views and clicks. A view requires at least 32% of the story in the viewport while visible. `tour` flags interaction without recording dates.
- `interest` holds one row per normalised email and the last signup link clicked (nav, hero, story, FAQ or `pricing` for the pricing page’s main and FAQ links). Only the first set of optional answers is saved, with a timestamp, role, system description, other users and willingness to take a 30-minute call. Treat free text as personal data.
- Apply [migrations](drizzle/) in filename order. The API accepts visit, tour, form and current story events, plus CTA attribution for nav, hero, FAQ, pricing and current stories. Historical flags and values remain in the database. Requests using retired events or the former budget CTA source are rejected.

### Reports

On an authorised database, bind `@source`, `@since` and `@until` as the SQL files explain. Set the observation window before launch and save a dated snapshot at close. Late entrants have less time to sign up. Story flags have no timestamps.

- [cohort.sql](scripts/cohort.sql) reports signups, roles, call offers and “just curious” by arm without email addresses. Each distinct first-visit browser ID counts once, even with several emails. Missing arms have no observations.
- [stories.sql](scripts/stories.sql) reports campaign views, clicks and attributed signups in fixed story order. Earlier stories get more exposure. The click rate counts viewers who clicked. Raw clicks can include people with no observed view. Direct traffic is excluded.

## Build and deploy

Edit the [page template](worker/page.html), [homepage](worker/home.html), [benefits](worker/benefits.html), [stories](worker/stories.html) and [pricing](worker/pricing.html). The [calculator](worker/pricing.js) reads thresholds and prices from the table. Both builds run the [tour](worker/demo.js) and [shared interactions](worker/main.js). Only the full page includes [campaign assignment](worker/assignment.js) and [signup and tracking](worker/signup.js).

Commit the offline pages regenerated by `npm test` or `npm run preview` with the source. The [Pages workflow](../.github/workflows/pages.yml) tests landing page changes on `main`, checks the exports and adjusts homepage links for Pages. It serves only the static preview.

The [build](scripts/) generates `worker/index.js` and `dist/` locally. Deploying the [backend](worker/backend.js) requires a runtime supporting `default.fetch(request, env)` and a persistent `env.DB` with migrations, prepared statements and batch operations. Set the canonical social image URL, confirm permissions and retention, review privacy copy and product claims, and test the campaign first. There is no backend deployment step or public results endpoint.

Cells uses the [MIT License](../LICENSE). DM Sans uses the [SIL Open Font License](worker/OFL.txt).
