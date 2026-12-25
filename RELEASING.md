# Releasing meguloabebe.com

Merging into `main` does not publish anything. The live site is built from the
`release` branch, and every release gets a version tag so it can be rolled back.

- `main`: finished work. Safe to merge into at any time.
- `release`: what live visitors see. It moves only when Megulo gives the go-ahead.
- `vX.Y.Z` tags: one per release. `v1.0.0` is what was live on Dec 22, 2026.

## Release (only after Megulo's go-ahead)

```bash
git fetch origin --tags
git push origin origin/main:release        # refuses if release has commits main lacks
git tag -a v1.1.0 origin/main -m "v1.1.0"  # next version number
git push origin v1.1.0
```

Pushing `release` starts the **Deploy** workflow, which publishes the site.

## Roll back

1. If prices changed since the version you're going back to, turn its Stripe
   links and prices back on first. The admin turns replaced ones off within an
   hour after a release, and nothing turns them back on. List the version's IDs:

```bash
git show v1.0.0:src/data/pricing.json | grep -E '"(paymentLinkId|priceId|setupPriceId)"'
```

   In the Stripe dashboard, turn on each payment link (`plink_...`) and price
   (`price_...`) that is off, and check them again an hour after the rollback.
   Once a later release replaces them, turn them off by hand.
2. GitHub, then **Actions**, then **Deploy**, then **Run workflow**. Under
   **Use workflow from**, pick the **Tags** tab and the last good version.
3. Move `release` back to that version so the next release starts from it:

```bash
git push --force origin v1.0.0^{commit}:refs/heads/release   # the good version
```

Then fix the problem on `main` and release a new version.
