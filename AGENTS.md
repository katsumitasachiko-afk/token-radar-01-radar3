# Conventions

- Build locally with `node main.ts --input ../token-radar-01-kit-97/input/snapshot.json --output ../.out-test`. Keep temporary build and diagnostic files in `../.out-test/`.
- Run `node scripts/verify-build.mjs --output ../.out-test` to verify browser refits, pooled validation counts, PNG integrity, and dossier bytes. `--record <json>` and `--compare <json>` support deterministic build comparisons.
- The InstaBox `bagusagent` home is `/data/home`; stage renders under `/data/home/workspace/makefun/.out-test/` and set Chromium scratch/cache/profile paths there. Suspend the machine after rendering.
- Valuation beats means beating both the training geometric-mean predictor and the average of five hash-salt median factor errors on both outer splits. The legacy single salt is comparison only.
