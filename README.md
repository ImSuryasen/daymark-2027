# Daymark · 2027 planner

Use Node 22 LTS or newer. Run `npm ci`, then `npm run dev`. Without Supabase the app is a **temporary sample workspace**. It resets on reload. Do not enter real information there.

## Enable private storage

1. Create a [Supabase project](https://supabase.com/dashboard). In its SQL Editor, run [schema.sql](supabase/schema.sql). The `planners` table stores one JSONB document per Auth user. Row-level security restricts reads and writes to the owner. Revision checks reject stale saves instead of overwriting another device's work.
2. In Authentication, disable public signups and create your own confirmed email/password user. Use a dedicated project. Do not share your password.
3. Create `.env.local` at the project root with these **public** client settings from the Supabase Connect dialog. Restart the dev server after changes.

   ```dotenv
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
   ```

4. Sign in. Under **Settings & data → Import private JSON**, select the local `private/2027-starter.json` supplied separately from the Git repository. Import once; the other devices will load it on sign-in. Imports **replace**, not merge. Use JSON backup before replacing anything. Check for a successful save and refresh on a second device. Changes load when a window regains focus. This is not an offline database or live collaborative editor.
5. Keep the local starter and exports in protected storage. They are plain text. Never commit them or place them in `public/`. Keep backups independent of Supabase, including if a free project is paused. A channel export is for analysis; only the full Settings backup restores everything.

## GitHub Pages

Publish only built assets, never the repository root. Before pushing, check `git status --short` and `git check-ignore private/2027-starter.json .env.local`. Create an empty GitHub repository and connect its remote to the local `main` branch. In **Settings → Pages** choose **GitHub Actions**. Add the same public client settings under **Settings → Secrets and variables → Actions → Variables**. Optionally add `VITE_MICROSOFT_CLIENT_ID` below. Push to `main` or run [Publish Daymark](.github/workflows/pages.yml) manually after changing variables. The workflow tests, builds with relative paths and publishes only `dist/`.

The website and its JavaScript are public. Never put a database password, service-role key, AI key or USDA key in `VITE_` settings. Use a dedicated origin or custom domain if other untrusted apps share your Pages origin: browser storage, including sign-in state, is shared across paths. Sign out on shared devices.

## Using the planner

- Pick a date and Day, Week (Monday first), Month or Year. Times are IST. The overview uses that period for cash and tasks, plus current goal progress and the selected week's habits. The reserve chart compares cumulative logged savings with the annual plan; future months carry the last balance, not assumed deposits.
- In Finance, monthly **Budget** categories `Income`, `Reserve` and `SIP` drive allocations. Use **Reserve** for actual transfers and negative withdrawals. Use **Expense** at purchase and **Settlement** for the card payment. Net cash flow here means income less spending, before savings and investments. **Holding** records are manual snapshots, separate from investment contributions. Unknown market values stay blank.
- Add goals with units, then edit current progress as you review. Tasks can repeat as independent dated entries. Habits use weekday checkboxes. **Planner & reviews** calculates summaries when opened, not via a background job. Choose a period, write a plan or rate a review and capture next steps.
- Create an Idea in Business to get its own tab. Add entries inside that tab. Select General for unassigned work. Each area's Records view supports search, type filters, all dates and editing.

## Optional connections

**Google Calendar.** On the published site, open Settings & data → Connect Google Calendar in a normal browser. Use the same Google account when reconnecting. Daymark requests only `calendar.app.created`, creates a separate **Daymark** calendar, and stores the offline authorization in Supabase Vault. The connection is tied to your planner account, not a device. Enable that calendar's sync and notifications in Google Calendar on each device and allow OS notifications.

Check **Add to Google Calendar** on any entry in any area. Select the date and start time (IST), duration and notifications. Defaults: 30 minutes with notifications 10 minutes before and at the start. A habit creates one event on its start date, regardless of its weekdays or end date. Repeated tasks still create one event per occurrence. A time alone never opts you in. Only the title, timing and completion status are sent, not notes or amounts. Completed events stay on the calendar without reminders. Unchecking or deleting removes the linked event on sync. Edit from Daymark, not Google: sync is one-way. Saving scheduled changes or opening the planner runs sync. On failure, the planner still saves; use **Sync calendar** to retry. Disconnect revokes access but leaves events in Google. Restoring a backup also reconciles the selected events.

For another deployment:

1. Enable Google Calendar API in a personal Google Cloud project. Configure the OAuth consent screen and a web client whose exact redirect URI is your HTTPS Pages URL including the trailing slash. Google can expire testing-mode grants after seven days.
2. Run [calendar.sql](supabase/calendar.sql) in the same project as the planner. Use Supabase Edge Function secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `DAYMARK_URL` (the exact redirect URI). Never put these in the frontend. The backend uses the provided database connection to access the private schema and Vault.
3. Run `supabase functions deploy calendar --remote=YOUR_PROJECT_REF --use-api --no-verify-jwt`. Every request is authenticated inside the function with Supabase Auth before reading any planner data. Check with `deno check --no-lock --node-modules-dir=none supabase/functions/calendar/index.ts` and `deno test --no-lock --node-modules-dir=none supabase/functions/calendar/events_test.ts`.

**Microsoft personal account.** Register a single-page application for personal accounts in [Microsoft Entra](https://entra.microsoft.com/). Add exact SPA redirect URIs for your site, e.g. `https://OWNER.github.io/REPO/redirect.html` and `http://localhost:5173/redirect.html` if developing via localhost. Use the same host to open the app. Add delegated Graph `Tasks.ReadWrite` and `Files.ReadWrite.AppFolder`. Put the public Application ID in `VITE_MICROSOFT_CLIENT_ID`. No client secret. Allow sign-in popups.

- In Settings, **Sync To Do** links all Task entries (not habits, assignments or exams) to one dedicated **Daymark 2027** list. Use the same account each time. Task edits sync while connected in the tab. Run sync again after reload or remote edits. Keep the Daymark ID in task notes. New remote tasks default to Professional; undated tasks receive a planner date. Use IST reminders. If both sides changed, choose a version at the prompt. Deletions do not propagate: remove a task on both sides before syncing again. Partial Graph failures may require reconciliation.
- OneDrive upload and import are explicit transfers of `Daymark-2027.csv` under **Apps → your app**, not automatic Excel workbook sync. [Personal accounts do not support the Excel table API](https://learn.microsoft.com/graph/api/workbook-list-tables). Preserve column names, IDs, ISO dates, decimal numbers, lowercase booleans and UTF-8 encoding when editing. Back up first.

**Nutrition and AI.** Deploy [the assistant Edge Function](supabase/functions/assistant/index.ts) in the same Supabase project. In Edge Function secrets set `PLANNER_USER_ID` to your Auth user's UUID. Add any of:

- `USDA_API_KEY` — [FoodData Central key](https://fdc.nal.usda.gov/api-key-signup). Search a meal ingredient by name, choose a matching result, set grams and edit the calculated kcal if needed. These are estimates, not medical advice.
- `AI_CHAT_URL` (full HTTPS OpenAI-compatible chat completions endpoint), `AI_MODEL`, `AI_API_KEY` — use a provider that supports JSON object responses. Check its privacy policy, free quota and cost controls first. The assistant sends the area/idea's date-scoped records, standing records and recent conversation when you click Send. Table search is not a privacy filter. For a weekly food review, select the previous week first. No live web research or autonomous changes: approve each proposed task.

From the project root using the [Supabase CLI](https://supabase.com/docs/guides/functions/deploy):

```sh
supabase login
supabase functions deploy assistant --project-ref YOUR_PROJECT_REF --no-verify-jwt
```

The function **itself** verifies the bearer token through Supabase Auth and checks the configured user ID before accessing providers. The CLI flag avoids the gateway's legacy JWT check for projects using newer signing keys. Never deploy without the in-function checks.

## Checks

`npm test` runs focused tests. `npm run build` checks types and produces the Pages bundle. `npm run preview` serves that bundle. To check the Edge Function separately use `deno check --no-lock --node-modules-dir=manual supabase/functions/assistant/index.ts`.
