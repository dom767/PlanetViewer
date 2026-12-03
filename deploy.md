# PlanetViewer deployment

Use Node.js with dependencies installed via `npm ci`. Development runs directly from HTML and ES modules; only deployment packages bundles.

- **Run Local**: `RunLocal.cmd` / `node actions/RunLocal.mjs` opens `StartServer.cmd` in a separate window and returns. Serves the working tree without packaging.
- **Deploy Local**: `DeployLocal.cmd` / `node actions/DeployLocal.mjs` refuses uncommitted changes, replaces `Export/Local`, stamps `0.0.C`, writes `build.json`, then serves the output in a separate window. Never claims a release.
- **Deploy Prod** (humans only): `DeployProd.cmd` / `node actions/DeployProd.mjs` refuses uncommitted changes and requires HEAD to be on its fetched upstream branch before claiming N on GitHub. C and the source hash are captured before the claim. Packages `Export/VersionN` stamped `0.N.C`, without overwriting release folders; compares hashes with a local build of the same source, uploads assets before HTML, and fails unless the live asset version matches.

Both servers use `PORT` when set, otherwise 8080. Stop the existing server before starting another on the same port. Closing the server window stops it. Agents use their assigned port and must never run Deploy Prod. The wrappers respect `AC_NO_PAUSE` on failure.

## Packaging

`actions/lib/build.mjs` provides `packageBuild({ dir, version })` and the standard manifest helpers. It bundles `js/main.js` with esbuild as minified ESM, minifies `css/app.css`, gzips the four catalog snapshots, copies `images/`, and rewrites `index.html` with page-relative bundle URLs and `self.__PLANETVIEWER_ASSET_VERSION__`. The runtime loader uses this global to version catalog fetches and decompress gzip bytes with `DecompressionStream`. There are no workers or separately loaded JS chunks.

Only HTML contains the version stamp; bundles and catalogs are identical across local and production builds of the same source. `build.json` records version, N, C, source commit, clean state, timestamp and SHA-256 hashes of shipped non-HTML files (excluding the manifest itself). HTML validation rejects unversioned local script/stylesheet URLs.

Catalog refresh is separate: run `npm run fetch-data` / `Fetch-Data.cmd`, and `npm run fetch-system-images` when needed, review the snapshots and commit before deploying. Packaging requires `data/exoplanets.json`, `nearby-stars.json`, `system-images.json` and `close-binaries.json`; it never refreshes them over the network.

`scripts/release-version.mjs` is copied from AgentController standards. It claims N through a VERSION-only commit on upstream, taking the highest of upstream VERSION, local VERSION and existing `Export/VersionN` folders, then adding one. Failed uploads leave a reserved number; never reuse it. If claiming advances the checkout to different app source, deployment stops before packaging: review and retry. Existing legacy export folders and `latest.json` are left alone and are no longer used. There is no separate Build or Export-Static action.

## Production destination

Requires the AWS CLI and Git upstream access. Dashboard deployments receive `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` from the hub vault secrets `aws-deploy-access-key-id` and `aws-deploy-secret-access-key`, configured under **Settings → Security → Vault → Configure AWS**. The action verifies the credentials before uploading and fails with a vault configuration message if they are incomplete or rejected. For permanent keys it removes stale session tokens and profiles from the AWS CLI environment. When neither key is present, local runs use the existing AWS CLI session, falling back to remote `aws login` or SSO login if needed. All AWS commands explicitly use `eu-west-2`.

- Bucket/prefix: `s3://baffledcat.com/exoplanetviewer/`
- Public entry: https://baffledcat.com/exoplanetviewer/index.html
- Assets: one-year immutable cache. Gzipped catalogs use `application/gzip` **without** Content-Encoding so the browser passes raw compressed bytes to DecompressionStream.
- HTML: uploaded last with `text/html; charset=utf-8` and a 60-second cache.
- Verification: fetches the public HTML with a cache-busting query and a timeout, checks HTTP success and exact `__PLANETVIEWER_ASSET_VERSION__` equality.

## Smoke test

After committing, run Deploy Local with the assigned PORT. In a WebGPU-capable browser check initial catalog load, a tour and Free flight, star selection, nearby stars, system images, and the displayed version. Confirm browser requests for bundles and all four gzip catalogs carry the same version, and no dev source trees ship. Then a human can run Deploy Prod from the dashboard.
