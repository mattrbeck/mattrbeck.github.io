# Site maintenance

The committed HTML is ready for GitHub Pages. Use Node 24 from the repository root for maintenance.

## Switching themes

Run `node scripts/theme.mjs coastal` for Coastal Gold, or `node scripts/theme.mjs winter` for Snowy Ridges. Review and commit the resulting HTML changes together. Both themes stay in the repository. The browser loads only the selected theme. Do not delete winter files.

The generator replaces the block between `<!-- theme:start -->` and `<!-- theme:end -->` in every index.html and 404.html. Include those markers in new pages. The résumé gets its own Coastal layout with the shared sky palette. To change the early palette restoration code, edit scripts/theme.mjs and regenerate. If the stored palette format changes, bump the version in both the generator and js/coastal-theme.js.

Winter uses a static CSS sky and a single snow canvas. The button in the lower left pauses snowfall for this tab. Reduced motion, printing and forced colors stop the animation automatically.

## Checks

Run `node scripts/theme.mjs --check` to verify that all page blocks match the homepage season. Run `node --test` for ride filtering and the daily contrast sweep. The sweep checks the four stops with and without peak sun glow, for primary, link and muted text. It does not evaluate every decorative pixel.

For browser checks, install Python Playwright in a virtual environment, then run the following commands.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py
```

Set CHROMIUM to an installed Chromium executable to use it instead. The suite generates both themes in a temporary copy, intercepts local requests and blocks third-party content. It covers small and large viewports, light and dark preferences, disabled JavaScript, keyboard and touch activation, reduced motion, snowfall controls and résumé print styles.

## Strava

Only explicitly public rides are eligible. The visibility check runs before requesting streams. New grants request activity:read. Existing refresh tokens retain their original scope until reauthorized. To narrow an existing grant, revoke the old authorization in Strava, authorize locally using scripts/fetch-strava.mjs, and replace STRAVA_REFRESH_TOKEN in GitHub Actions.

The importer skips publication when no eligible activities are found, leaving the previous snapshot in place. Changes to visibility on Strava do not erase previously published files, Git history or workflow logs. Review previously published rides separately if privacy settings have changed.

## Fonts

The Latin variable WOFF2 files are the unmodified normal and italic latin-wght files from @fontsource-variable/josefin-sans and @fontsource-variable/crimson-pro, both version 5.3.1. Each family has an OFL license in fonts/. Include additional subsets if the site expands beyond Latin coverage.
