# RACEPLAN · Vercel deployment package

This package prepares the current RACEPLAN 0.9.32 prototype as a static website.

## Deploy using your Vercel account

1. Sign in at https://vercel.com/dashboard.
2. Choose **Add New… → Project**.
3. Import a Git repository if you have one, or use Vercel's dashboard deployment flow to upload the project folder if available on your account.
4. Set the project root to this folder, where `index.html` and `vercel.json` are located.
5. Framework preset: **Other**.
6. Build command: leave blank.
7. Output directory: leave blank or use `.` if the dashboard requires a value.
8. Deploy, then open the generated HTTPS URL on your Android phone.

## Important data note

This deployment hosts the RACEPLAN 0.9.32 prototype, including the redesigned Overview, Dashboard/Activities sub-tabs, and Journal Edition / Field Edition theme switch. The current prototype functionality and calculation logic are retained. It does not add cloud accounts or cloud activity storage.

Activity history, fuel profile and weather history still use browser-local IndexedDB/localStorage. HTTPS provides a stable website origin, which is a better basis for testing persistence, but data remains device/browser-specific and is not synchronised across devices. Keep the original FIT files and JSON backup.

Supabase authentication and cloud activity storage are not included in this package. They require a separate backend integration, database schema, access rules and testing.

## Included

- `index.html`
- `scripts/1.js` through `scripts/9.js`
- `vercel.json`
- `.gitignore`

No build step or framework is required.
