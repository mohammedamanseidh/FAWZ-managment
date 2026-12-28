# FAWZ

Store and shop manager for phones. By HAYAT TECH.

- `web/` the app (owner and staff), `portal/` the portal of the person who runs FAWZ, `server.js` the server, `schema.sql` the tables.
- `npm install`, `npm run build`, then `npm start` with `DATABASE_URL` (Postgres) and `ADMIN_SETUP` (a long random code).
- The app is at `/`, the portal at `/portal`. Open `/portal#setup/<ADMIN_SETUP>` once to choose the portal password. A new `ADMIN_SETUP` value gives a new link if the password is forgotten.
- `node build.js sample` makes `dist/sample.html`, the page with only the sample shop.
- Checks: start the server on an empty local database, then run `npm test` with the same `ADMIN_SETUP`.

Never put passwords or `ADMIN_SETUP` in this repository.

## Android app

`android/` is a small app around the online page (camera, saving the report, sharing, Back, invitation links). Changes to `web/` reach it by themselves. Only a change in `android/` needs `android/build.sh`, a higher `versionCode`, and the same signing key, which is kept outside this repository.
