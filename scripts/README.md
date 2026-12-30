# Scripts

- **validate-browser-safe.js** – Validates that SDK builds are browser-safe (no Node-only APIs).

## Sanity / reporting

The **canonical** sanity report is at repo root: **sanity-report.mjs** (run via `npm run test:sanity-report`).

One legacy report script (Slack/GOCD integration) is in this folder:

- **sanity-report-dev11.mjs** – Dev11 pipeline (run from repo root: `node scripts/sanity-report-dev11.mjs`).
