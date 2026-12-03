# cubo · the Worker of the visit counter

The app counts visits with [GoatCounter](https://www.goatcounter.com): no cookies and no personal data. Ad blockers
block GoatCounter's own addresses, so the app keeps GoatCounter's script with its own files (`v.js`, the official
`count.js` unchanged) and sends each visit to this Cloudflare Worker, which records it with GoatCounter's API. The
comments in `index.js` explain the details; `tests/worker.test.js` checks it.

## Deploy it from the web dashboard (nothing to install)

1. **GoatCounter API key.** In GoatCounter (<https://cubo-rubik-byarcy.goatcounter.com>), open **Settings → API**,
   create a key with only the **Record pageviews** permission, and copy it. Keep it private: it never goes in this
   repository.
2. **Cloudflare account.** Sign up at <https://dash.cloudflare.com>. The Free plan is enough (up to 100,000 requests a
   day).
3. **Your `workers.dev` subdomain.** It is part of the Worker's address, which is public in `index.html`, so make it a
   neutral name: on the **Workers & Pages** page, select **Change** next to **Your subdomain**.
4. **Create the Worker.** On **Workers & Pages**, select **Create application**, start from the **Hello World** template,
   name it `cubo`, and select **Deploy**.
5. **Paste the code.** Select **Edit code**, replace all the code with `index.js` from this folder, and select
   **Deploy**.
6. **Add the key.** In the Worker, go to **Settings → Variables and Secrets**, select **Add**, choose the type
   **Secret**, name it `GOATCOUNTER_TOKEN`, paste the key from step 1, and deploy.
7. **Use its address.** The Worker's page shows it: `https://cubo.<subdomain>.workers.dev`. The app sends visits to that
   address plus `/p`, in the `data-goatcounter` attribute of the last script in `index.html`.

To check it, open `https://cubo.<subdomain>.workers.dev/p` in a browser: it answers `Forbidden`, which is right, because
that visit doesn't come from the app's site. Once the app is published, a visit to it shows up in GoatCounter within a
minute. If a visit isn't taken, the answer of `/p` (in the browser's developer tools, Network tab) carries the reason in
the `X-Goatcounter` header.

## Deploy it from a terminal (optional)

From this folder, with Node.js: `npx wrangler deploy`, and once, `npx wrangler secret put GOATCOUNTER_TOKEN`
(`wrangler.toml` has the settings).

## Notes

- Only the app's sites can use it: `ORIGINS` in `index.js`.
- GoatCounter takes at most 60 visits every 2 minutes from one address. The Worker gives it the visitor's address, so
  the limit applies to each visitor and not to all of them together.
