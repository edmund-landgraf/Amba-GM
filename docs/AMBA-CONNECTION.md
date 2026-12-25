# AMBA connection and module selection

## Existing AMBA contract

The current AMBA API already provides the module list used by its authoring module picker:

- `GET /api/v1/auth/me` checks the authenticated session.
- `GET /api/v1/modules?status=both` returns the signed-in user's module list, including draft and published modules.
- Each list row includes module metadata, a subtitle when present, and the counts needed for a lightweight overview. The route is user-scoped and excludes the user-content workspace.

AMBA GM calls these endpoints with the browser's existing AMBA session cookie (`credentials: include`). It does not collect or persist an AMBA password or API token. The app displays this list in a native dropdown, then opens an overview based on the selected module row.

## Environment

Production GM host is **`https://amba-gm.unwhelm.online`** (not `amba-play`, which is an unrelated app). AMBA must allow that GM origin in credentialed CORS and set `AMBA_GM_RUNTIME_ORIGIN` to the same value. Outside production, `http://localhost:3010` and `http://127.0.0.1:3010` are also allowed.

`public/config.js` sets `apiBaseUrl` and `appUrl` (AMBA sign-in). On **127.0.0.1 / localhost** it automatically points at the local AMBA stack (`:3101` API, `:5190` Vite UI) so session cookies are same-site. On the hosted GM origin it uses production AMBA. Browsers do not send production AMBA cookies to `http://127.0.0.1:3010`; use **Sign in to AMBA** on the connect panel, then **Connect to AMBA** in the same browser.

Run the static shell with Node 20 or later:

```sh
npm run dev
```

The server listens on `http://127.0.0.1:3010` by default. Set `PORT` to change the port.

## Play Now read path

- `GET /api/v1/modules?status=published` — published modules only for the picker.
- `GET /api/v1/modules/:moduleId/syndication` — confirms a full export exists and exposes `refreshedAt` (not authoring draft flags).
- `GET /api/v1/modules/:moduleId/syndication/gm` — full GM tree, pages, and challenge metadata for the workspace.

Campaign writes use `gm-runtime-authorize` on AMBA plus `POST /api/gm/campaigns/execute` on the GM server (see [`SERVER-PERSISTENCE.md`](./SERVER-PERSISTENCE.md)).

No credentials are stored by this app. Syndication and module list calls are read-only against AMBA.
