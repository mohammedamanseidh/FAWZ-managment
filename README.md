# FAWZ

Store and shop manager for phones. By HAYAT TECH.

- `web/` the app (owner and staff), `portal/` the portal of the person who runs FAWZ, `server.js` the server, `schema.sql` the tables.
- `npm install`, `npm run build`, then `npm start` with `DATABASE_URL` (Postgres) and `ADMIN_SETUP` (a long random code).
- The website (`web/site.*`) is at `/` for visitors and always at `/website`. The app is at `/app`, and also at `/` for a phone that is signed in and for the Android app. The portal is at `/portal`. Open `/portal#setup/<ADMIN_SETUP>` once to choose the portal password. A new `ADMIN_SETUP` value gives a new link if the password is forgotten.
- `node build.js sample` makes `dist/sample.html`, the page with only the sample shop.
- `node tools/shots.cjs` takes the website's phone pictures again from the sample shop.
- Prices, bank accounts, promo codes and the SMS service (AfroMessage or GeezSMS) are set in the portal. Without an SMS token, accounts open without a code.
- Sales by the staff reach the owner as a banner in the app, and as web push in browsers (keys are made by the server and kept in the database). `/api/alerts` is for the Android app.
- Checks: start the server on an empty local database with `SMS_BASE=http://localhost:3999`, then run `npm test` with the same `DATABASE_URL` and `ADMIN_SETUP`.

Never put passwords or `ADMIN_SETUP` in this repository.

## Android app

`android/` is a small app around the online page (camera, saving the report, sharing, Back, invitation links, and `Alerts.java`, which asks for new sales every few minutes while the app is closed). Changes to `web/` reach it by themselves. Only a change in `android/` needs `android/build.sh`, a higher `versionCode`, and the same signing key, which is kept outside this repository.
