#!/usr/bin/env node
// Humans only: claims a release on GitHub, uploads assets, then HTML.
import path from "node:path";
import { execFileSync } from "node:child_process";
import { compareToLocal, describe, exportRoot, highestRelease, packageBuild,
  prepareDir, requireClean, root, writeManifest } from "./lib/build.mjs";
import { assertHeadOnUpstream, claimVersion, commitCount, formatVersion, sourceOf } from "../scripts/release-version.mjs";

const source = sourceOf(root);
requireClean(source);
assertHeadOnUpstream(root);
const c = commitCount(root);
const n = claimVersion(root, { floor: highestRelease() });
const version = formatVersion(n, c);
console.log(`Deploy Prod: ${describe(version, source)}`);
// Claiming can fast-forward the checkout. Never package different source under C.
if (execFileSync("git", ["diff", source.commit, "HEAD", "--", ".", ":(exclude)VERSION"], { cwd: root, encoding: "utf8", windowsHide: true }).trim()) {
  throw new Error("Upstream advanced during the claim. Review the updated checkout and retry; the claimed number is reserved.");
}
const dir = prepareDir(path.join(exportRoot, `Version${n}`));
await packageBuild({ dir, version });
compareToLocal(writeManifest(dir, { version, n, c, source }));

function aws(args) {
  execFileSync("aws", args, { cwd: root, stdio: "inherit", windowsHide: true });
}
try {
  execFileSync("aws", ["sts", "get-caller-identity"], { stdio: "ignore", windowsHide: true });
} catch {
  console.log("AWS authentication required. Complete aws login in the browser.");
  aws(["login"]);
  execFileSync("aws", ["sts", "get-caller-identity"], { stdio: "ignore", windowsHide: true });
}
const destination = "s3://baffledcat.com/exoplanetviewer/";
const cache = "public, max-age=31536000, immutable";
aws(["s3", "sync", dir, destination, "--delete", "--exclude", "index.html", "--exclude", "*.json.gz", "--cache-control", cache]);
// Raw gzip bytes: application/gzip, without Content-Encoding (client decompresses).
aws(["s3", "sync", dir, destination, "--exclude", "*", "--include", "*.json.gz", "--content-type", "application/gzip", "--cache-control", cache]);
aws(["s3", "cp", path.join(dir, "index.html"), destination + "index.html", "--cache-control", "public, max-age=60", "--content-type", "text/html; charset=utf-8"]);
const url = new URL("https://baffledcat.com/exoplanetviewer/index.html");
url.searchParams.set("verify", version + "-" + Date.now());
const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(30000) });
if (!response.ok) throw new Error(`Live verification failed: HTTP ${response.status}`);
const html = await response.text();
const live = /__PLANETVIEWER_ASSET_VERSION__\s*=\s*["']([^"']+)["']/.exec(html)?.[1];
if (live !== version) throw new Error(`Live version ${live ?? "missing"}; expected ${version}`);
console.log(`Verified live version ${version} at ${url.origin}${url.pathname}`);
