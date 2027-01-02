# Daymark · 2027 planner

Use Node 22 LTS or newer. Run `npm ci`, then `npm run dev`. Without Supabase the app opens an empty local preview that resets on reload. Do not enter real information there.

## Enable private storage

1. Create a [Supabase project](https://supabase.com/dashboard). In its SQL Editor, run [schema.sql](supabase/schema.sql). The `planners` table stores one JSONB document per Auth user. Row-level security restricts reads and writes to the owner. Revision checks reject stale saves instead of overwriting another device's work.
2. In Authentication, keep public signups disabled during setup and create a confirmed owner account first. Use a dedicated project. Follow [Public registration](#public-registration) before enabling signups.
3. Create `.env.local` at the project root with these **public** client settings from the Supabase Connect dialog. Restart the dev server after changes.

   ```dotenv
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
   ```

4. Sign in. A new workspace starts empty with no financial target. Add entries directly, or restore an existing full backup under **Settings & data → Import private JSON**. Imports **replace**, not merge. Changes load when a window regains focus. This is not an offline database or live collaborative editor.
5. Save a JSON backup before replacing data. Keep exports in protected storage. They are not encrypted. Never commit them or place them in `public/`. Keep backups independent of Supabase, including if a free project is paused. Reports are for analysis; only the full Settings backup restores everything.

## Public registration

1. Set Supabase Authentication → URL Configuration → Site URL to the exact published HTTPS URL including its trailing slash. Enable email/password, **Confirm email** and custom SMTP. Keep anonymous sign-in disabled. Configure Brevo's SMTP login and SMTP key with a verified sender; disable email link tracking. Supabase's default SMTP does not support arbitrary public recipients.
2. Use a verified Brevo sender matching the oldest confirmed Daymark user's email. Save a separate Brevo v3 API key in **Supabase Vault** as `daymark_brevo_api_key`. Never put either key or the notification address in browser settings or source control.
3. Run [signup-notifications.sql](supabase/signup-notifications.sql) once as the database owner. It pins the oldest confirmed user's ID at installation; confirm this is the intended recipient. Set `daymark_private.signup_settings.users_url` to the project's Supabase Authentication → Users URL. The job ignores accounts created before installation. Re-running the SQL does not reset that cutoff.
4. Enable **Allow new users to sign up** under Sign In / Providers. Keep the confirmation template linked to `{{ .ConfirmationURL }}`. Signup and resend both explicitly request the app directory (including `/daymark-2027/` on GitHub Pages), not the domain root. Test both emails.

On **Sign in** and **Sign up**, use the eye button to show or hide each password independently. Switching between these screens hides passwords again.

Open the newest link once. If the link has already been used or an older link led to a 404, open the published app and **Sign in** first. Supabase does not resend signup mail to verified accounts, even when the request returns success. For an unverified account choose **Resend verification email** on the sign-in screen. Wait at least 60 seconds between requests; check spam, SMTP delivery logs and provider rate limits if needed.

The private `daymark-signup-notifications` cron job checks for verified accounts every minute, delivering one pending alert per run. It records provider acceptance, not inbox delivery. Failed requests retry with backoff for up to eight attempts. Check `daymark_private.signup_notifications` for pending or failed deliveries and `cron.job_run_details` for job errors. After resolving a provider error, reset `attempts` to 0 and `retry_at` to `now()` for the affected unsent row. No browser can trigger this mail directly.

To keep a user, do nothing. To remove one, open Authentication → Users in the owner’s Supabase dashboard, verify the address and delete the account. This also deletes that user's planner and saved calendar link. Deleting is not a ban against future registration. Never give app users dashboard access.

## GitHub Pages

Publish only built assets, never the repository root. Before pushing, check `git status --short` and `git check-ignore private/ .env.local`. Create an empty GitHub repository and connect its remote to the local `main` branch. In **Settings → Pages** choose **GitHub Actions**. Add the same public client settings under **Settings → Secrets and variables → Actions → Variables**. Optionally add `VITE_MICROSOFT_CLIENT_ID` below. Push to `main` or run [Publish Daymark](.github/workflows/pages.yml) manually after changing variables. The workflow tests, builds with relative paths and publishes only `dist/`.

The website and its JavaScript are public. Never put a database password, service-role key, AI key or USDA key in `VITE_` settings. Use a dedicated origin or custom domain if other untrusted apps share your Pages origin: browser storage, including sign-in state, is shared across paths. Sign out on shared devices.

## Using the planner

- The dashboard uses translucent green panels and short animations for navigation, actions and charts. Turn on **Reduce Motion** in your device’s accessibility settings to disable dashboard animations and smooth scrolling.
- **Notes** supports headings, bold, italics, underline, strikethrough, bullet and numbered lists, and undo/redo. Plans and reviews open with a larger writing area. **Expand** gives you a focused editor; choose **Back to entry** or press Escape, then save the entry. The 12,000-character limit applies to text, not formatting. JSON backups and Daymark finance CSV retain formatting. Search, Microsoft To Do and the assistant continue to use plain text.
- In **Add entry**, choose an area to see its specific entry types first, then a short Planning group. Older entries remain editable. Use **Planner & reviews** for plans and reviews in any area.
- Business distinguishes customer interviews, leads, customer feedback, product launches and milestones from Professional job interviews, meetings, certifications and achievements. Health measures water in ml and body measurements in cm, and supports appointments. Academic includes lectures, revision hours, quizzes and percentage grades. Revision counts toward study hours.
- **Personal** groups errands, chores, shopping lists and home maintenance under **Home**. Use **People** for family time, catch-ups, birthdays and anniversaries. **Free time** tracks minutes spent on hobbies, reading and self-care, plus trips. Home tasks, people events and trips appear in Agenda. Shopping lists do not create expenses, and important dates are single events, not annual repeats. Add personal habits under **Goals** or filter the planner to Personal.
- **Overview**, **Planner & reviews** and **Personal** start on the current week (Monday first). **Health & fitness** starts on today; the other areas start on the current month. Date and period choices stay with each page while you navigate. Times are IST.
- **Agenda** uses the due date when present, otherwise the entry date. Earlier missed deadlines also appear in the current period. Use the checkboxes to complete tasks and record habits, or select a title to edit it. **Records** uses entry dates, with search, type filters and an **All dates** option.
- **Planner & reviews → Summary → Daily logs** opens expanded. Add or edit entries by date, not deadline. Check a task to move it to that day's completed group, or uncheck to reopen. **Show completed** hides unfinished entries and expands each day's completed group. Untick it to restore the normal view. Scheduled habit checks count only for that date. On small screens, scroll inside the table. Day shows one date; in Month and Year the table arrows browse weeks without changing the summary period.
- Log one formatted **Achievement**, **Failure** and **Learning** per day. Choose **Save**, then **Close**. Select a logged note to edit it, or clear its text and confirm removal. These notes belong to your account across all area filters. They are included in private JSON backups, not sent to Microsoft To Do or Google Calendar.
- **Planner & reviews → Records** downloads Excel or Word for the week, month or year containing the selected date. The export range shown applies even when browsing **All dates**. Downloads respect area, activity, type and search filters, not pagination. Each area with matching entries has its own sheet or section; checks have their own dates. With all areas and no filters, you can include daily reflections. Notes export as text. Excel includes column filters.
- **Overview** shows tasks and weekly habits first by default. Select an area card for details, or use **Customize overview** to hide or reorder panels. Goal progress reflects active goals; the reserve chart compares logged savings with the annual plan, not assumed deposits.
- Finance opens in Month view. Change the date or period to review the consolidated picture. Activity covers the selected period; balances include entries through its last day. See [Finance & investing](#finance--investing).
- Add goals with units, then edit current progress as you review. Tasks can repeat as independent dated entries. Habits use weekday checkboxes. **Planner & reviews** calculates summaries when opened, not via a background job. Choose a period, write a plan or rate a review and capture next steps.
- Create an Idea in Business and choose it in the workspace selector to keep its records, exports and chat separate. **General** shows unassigned work. Area summaries link to focused sections such as Customers, Nutrition, Job search and Study.

## Finance & investing

1. **Accounts & cards**: add named bank or cash accounts and credit cards manually. Never enter banking credentials or full card numbers. Rename or split any existing opening snapshot instead of duplicating it. Set an opening date before linked transactions. Edit a tile to rename, archive, restore or delete it. Linked accounts, cards and holdings can only be archived; their balances and history remain. Use Activity to see the running balance.
2. **Spending and income**: log a purchase once against its payment source. Use Refund to reduce spending and reverse the payment. Card payments are Settlements from a bank, never new expenses. Transfers move money between banks. Categories, account filters and search help reconcile transactions. Unlinked legacy cash movements still appear in activity, not account balances. Match them manually before relying on the balances.
3. **Cards**: opening debt is already billed and due on the first configured payment day on or after opening. A legacy one-off statement retains its original due date. Purchases through the statement day are billed then and due on the next payment day. Short months use the last available day. Repayments and refunds reduce the oldest charges first. Estimates exclude unlogged fees, interest and issuer adjustments. Verify against your statements.
4. **Investments**: create one Holding per security. Existing aggregate snapshots still work; enter opening units to trade against one. For a new asset start with zero units and cost. Log each buy, SIP or sale with total after fees, units and bank. Same-day trades use entry order. Sales use weighted average cost for tracking, not tax reporting. Set the latest per-unit price manually; the optional NSE or BSE ticker opens Google Finance in a new tab. There is no live price feed. Valuations use the latest entered price even for past periods; missing prices use cost for estimates, not assumed gains.
5. **Emergency and Savings**: keep these pots separate from spending balances. Enter money already set aside as Opening balance, not a deposit. Deposits reduce the selected bank balance; withdrawals return money. Use the same savings pot name for related transfers. The reserve goal is editable.
6. **Budgets**: recurring monthly plans never move money. Use allocation groups `Income`, `Reserve`, `SIP` and `Living`; match expense categories to individual Living budget titles. **Planning** includes scheduled bills and subscriptions. Each reminder covers one due date. Completing it does not move money; log the actual expense or card payment separately.

Net worth = banks and cash + separate pots + holdings + card credits − outstanding card debt. Net spending = expenses − refunds. Income less net spending is before investments and savings. Use a full JSON backup before importing data; older Daymark finance CSV files are also readable.

## Optional connections

**Google Calendar.** On the published site, open Settings & data → Connect Google Calendar in a normal browser. Use the same Google account when reconnecting. Daymark requests only `calendar.app.created`, creates a separate **Daymark** calendar, and stores the offline authorization in Supabase Vault. The connection is tied to your planner account, not a device. Enable that calendar's sync and notifications in Google Calendar on each device and allow OS notifications.

Check **Add to Google Calendar** on any entry in any area. Select the date and start time (IST), duration and notifications. Defaults: 30 minutes with notifications 10 minutes before and at the start. A habit creates one event on its start date, regardless of its weekdays or end date. Repeated tasks still create one event per occurrence. A time alone never opts you in. Only the title, timing and completion status are sent, not notes or amounts. Completed events stay on the calendar without reminders. Unchecking or deleting removes the linked event on sync. Edit from Daymark, not Google: sync is one-way. Saving scheduled changes or opening the planner runs sync. On failure, the planner still saves; use **Sync calendar** to retry. Disconnect revokes access but leaves events in Google. Restoring a backup also reconciles the selected events.

For another deployment:

1. Enable Google Calendar API in a personal Google Cloud project. Configure the OAuth consent screen and a web client whose exact redirect URI is your HTTPS Pages URL including the trailing slash. Google can expire testing-mode grants after seven days.
2. Run [calendar.sql](supabase/calendar.sql) in the same project as the planner. Use Supabase Edge Function secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `DAYMARK_URL` (the exact redirect URI). Never put these in the frontend. The backend uses the provided database connection to access the private schema and Vault.
3. Run `supabase functions deploy calendar --remote=YOUR_PROJECT_REF --use-api --no-verify-jwt`. Every request is authenticated inside the function with Supabase Auth before reading any planner data. Check with `deno check --no-lock --node-modules-dir=none supabase/functions/calendar/index.ts` and `deno test --no-lock --node-modules-dir=none supabase/functions/calendar/events_test.ts`.

**Microsoft personal account.** Register a single-page application for personal accounts in [Microsoft Entra](https://entra.microsoft.com/). Add exact SPA redirect URIs for your site, e.g. `https://OWNER.github.io/REPO/redirect.html` and `http://localhost:5173/redirect.html` if developing via localhost. Open the app with the same hostname, not `127.0.0.1`. Configure delegated Microsoft Graph `Tasks.ReadWrite`. OneDrive separately requests `Files.ReadWrite.AppFolder` only on use. Put the public Application ID in `VITE_MICROSOFT_CLIENT_ID` locally and in GitHub Actions variables, then rebuild. No client secret. Allow sign-in popups.

- In **Settings & data → Microsoft To Do**, sign in with your personal account, or sign in when adding your first checked entry. Microsoft credentials stay in the browser session, not Supabase. Use the same Microsoft account for each Daymark workspace across devices. Sign in again in a new tab or after signing out.
- **Add to Microsoft To Do** starts checked for new entries in every area. Existing entries are not opted in automatically. Checked entries send their details, including notes, amounts and health information, to the built-in **Tasks** list. Uncheck it to keep the entry out of To Do. Keep the `[Daymark:…]` marker in task notes so retries identify the same copy.
- **Due date** and **Time** are optional. The planner's entry date is for reporting and is not a Microsoft deadline. A time sets a reminder in IST on the due date or, without one, on the entry date. Google Calendar still requires both a start date and a time.
- Saving sends checked changes while connected. Return to the tab or choose **Sync To Do** to pull completion changes only. Microsoft titles and notes never replace planner data. Unrelated tasks are not imported. Deleting or unlinking in Daymark leaves the Microsoft copy alone. A failed sync leaves the Daymark entry pending; reconnect and retry. Do not store passwords, card numbers or private credentials in entries.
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
