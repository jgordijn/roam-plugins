# Kia EV6

The Coding sidebar shows the number of trips returned by `daily-check`, including trips missing a description but excluding protected history on databases with the history lock. Expand **Kia EV6** to see this month’s private, business and unclassified kilometres (Europe/Amsterdam) and review pending trips in date order. Check the time, distance and route, fill in stops if needed, then select **Privé** (defaults to “Privé”) or enter a reason and select **Zakelijk**. Either button saves immediately, without learning a rule. Vorige/Volgende skip without saving. Split mileage must be reviewed separately. The badge refreshes every two minutes while closed; use Vernieuwen while reviewing.

## Setup

This plugin requires a separate, self-hosted trip API on the database host. The API server is not included in this repository. Each trusted Pi Roam server needs Tailscale access to that host and its own copy of the following files under `~/.config/kia-trip-admin/` (directory mode 700, files mode 600):

- `roam.url`: the HTTPS Tailscale Serve base URL, including any path prefix. See `examples/roam.url.example` in this repository. Do not append `/v1/pending`.
- `roam.token`: the secret token only, without `Bearer` or `KIA_TRIP_TOKEN=`. Transfer it securely from an existing server. Never commit either file.

The sidebar is available to people with Admin access by default. Review permission includes both reading and saving. A `!` instead of a count means sync failed; check the API service, Tailscale URL and token, then select **Vernieuwen**. The plugin connects directly to the API even if all other Pi Roam servers are offline.
