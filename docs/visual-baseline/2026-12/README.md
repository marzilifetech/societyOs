# Visual baseline — December 2026

Screenshots of the product **before** design system v2 is switched on, so every
visible change after this point can be compared against what was there.

## `admin-public/`

admin-web's public pages (`/login`, `/care/login`, `/privacy-policy`,
`/support`, `/account-deletion`), full page, at two sizes: Playwright's
"Desktop Chrome" (1280 wide) and "Pixel 7". Taken from `next dev` on
2026-12-04, before admin-web read `@marzi/tokens`.

Wiring the token theme, the token CSS and `@marzi/ui-web` into admin-web
(the commit that adds this folder) was checked against them with
`toHaveScreenshot({ maxDiffPixels: 0 })`: all ten identical, with the new
stylesheet confirmed loaded.

Still to capture (plan §2.6): the authed admin pages (they need a signed-in
session against a backend), and the Maestro device screenshots of the top
resident and staff screens.
