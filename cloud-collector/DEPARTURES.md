# Exodus two-hour monitor

This update supersedes the 15-minute schedule. Cron runs at 10 minutes past each even UTC hour to allow for reporting lag. It reads the preceding completed two-hour UTC block. FlightAware AeroAPI departures supply actual_off timestamps. The ADS-B map is independent. Only aggregate counts are stored for 90 days. No external notifications are sent.

1. Keep the existing D1 binding and migrations for observations. Replace the placeholder database ID in wrangler.jsonc locally with the existing database ID. The departures table is created on first collection.
2. Before enabling, confirm AeroAPI coverage, pricing and public display rights. Five airports × 12 checks × 1–5 pages means 60–300 API requests per day before retries. Never put the key in Pages or source control.
3. From cloud-collector run npx wrangler secret put AEROAPI_KEY and npx wrangler deploy with your authorized account. Preserve any existing production settings. Set EXODUS_COLLECTOR_URL in Pages to the Worker HTTPS origin and redeploy Pages.
4. After the first scheduled run check /departures?region=la on the Worker and /api/departures/la on Pages. Compare a window with provider records before sharing. Run node --test cloud-collector/departures.test.mjs from the repository root.

LA KVNY (Van Nuys), NYC KTEB (Teterboro), Miami KOPF (Opa-locka), SF Bay KSJC (San Jose), London EGLF (Farnborough). Edit airports in departures.js to change coverage. These are individual airports. The existing ICAO allowlist misses some types and cannot verify private ownership. Blocked, delayed or unreported flights may be absent. Above five pages the window is discarded.

Use the most recent 4–8 matching local weekday and start-hour observations. DST can delay baseline availability. Below five jets always green after warmup. Compare against mean floored at one jet. Yellow starts at 1.5×, orange at 2×, red at 3×. Gray indicates incomplete history or unavailable data. Refresh manually for latest results between browser refreshes.
