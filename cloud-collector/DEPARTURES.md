# Exodus two-hour monitor

This update supersedes the 15-minute schedule. Cron runs at 10 minutes past each even UTC hour to allow for reporting lag. It reads the preceding completed two-hour UTC block. FlightAware AeroAPI departures supply actual_off timestamps. The ADS-B map is independent. Only aggregate counts are stored for 90 days. Email notifications are optional and disabled by default.

1. Keep the existing D1 binding and migrations for observations. Replace the placeholder database ID in wrangler.jsonc locally with the existing database ID. The departures table is created on first collection.
2. Before enabling, confirm AeroAPI coverage, pricing and public display rights. Five airports × 12 checks × 1–5 pages means 60–300 API requests per day before retries. Never put the key in Pages or source control.
3. From cloud-collector run npx wrangler secret put AEROAPI_KEY and npx wrangler deploy with your authorized account. Preserve any existing production settings. Set EXODUS_COLLECTOR_URL in Pages to the Worker HTTPS origin and redeploy Pages.
4. After the first scheduled run check /departures?region=la on the Worker and /api/departures/la on Pages. Compare a window with provider records before sharing. Run node --test cloud-collector/departures.test.mjs from the repository root.

LA KVNY (Van Nuys), NYC KTEB (Teterboro), Miami KOPF (Opa-locka), SF Bay KSJC (San Jose), London EGLF (Farnborough). Edit airports in departures.js to change coverage. These are individual airports. The existing ICAO allowlist misses some types and cannot verify private ownership. Blocked, delayed or unreported flights may be absent. Above five pages the window is discarded.

Use the most recent 4–8 matching local weekday and start-hour observations. DST can delay baseline availability. Below five jets always green after warmup. Compare against mean floored at one jet. Yellow starts at 1.5×, orange at 2×, red at 3×. Gray indicates incomplete history or unavailable data. Refresh manually for latest results between browser refreshes.

## Enable personal jet activity alerts

Alerts are disabled until explicitly enabled. Verify departure counts and at least four matching weeks of history before enabling. Set up Cloudflare Email Service for your sending domain and verify your personal destination address. The Workers Free plan supports verified recipients. See https://developers.cloudflare.com/email-service/configuration/send-bindings/ and https://developers.cloudflare.com/email-service/api/send-emails/workers-api/.

1. Add an Email Service sending binding named EMAIL to the Worker's Wrangler configuration, restricted to your verified recipient with destination_address. Keep this recipient-specific configuration locally; do not commit personal email addresses.
2. Store ALERT_FROM and ALERT_TO using Wrangler secrets (or dashboard secret variables), with the sender on your onboarded domain and the recipient verified. Do not share the values in chat.
3. Set ALERTS_ENABLED to the string true in Worker variables, preserve all existing configuration, and deploy the Worker after reviewing tests. Leave unset or false to disable notifications.
4. The scheduled handler emails on the first orange or red sample and once on escalation from orange to red. Normal or elevated resets the episode; outages or missing history do not reset it. D1 retains per-region alert state and prevents repeats for a window. A failed email attempt can retry on a subsequent fresh elevated window; check Worker logs.

The dashboard shows the existing color-coded status with an explicit high/exceptional activity label; no sound plays automatically. An alarm indicates unusual aggregate activity, not cause, risk, intent, or a verified emergency. Test with the mocked email transport; do not fabricate production observations.
