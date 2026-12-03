import test from "node:test";
import assert from "node:assert/strict";
import { createAws } from "../actions/lib/aws.mjs";

test("rejects incomplete vault credentials before running AWS", () => {
  assert.throws(() => createAws({ env: { AWS_ACCESS_KEY_ID: " key " } }), /aws-deploy-access-key-id.*aws-deploy-secret-access-key/);
});

test("permanent credentials are trimmed and stale session settings removed", () => {
  const calls = [];
  const client = createAws({ env: { AWS_ACCESS_KEY_ID: " AKIA123 ", AWS_SECRET_ACCESS_KEY: " secret ", AWS_SESSION_TOKEN: "stale", AWS_PROFILE: "stale", AWS_DEFAULT_PROFILE: "stale" }, run: (...args) => calls.push(args) });
  client.ensureSession();
  client.aws(["s3", "sync"]);
  for (const [, args, options] of calls) {
    assert.deepEqual(args.slice(-2), ["--region", "eu-west-2"]);
    assert.equal(options.env.AWS_ACCESS_KEY_ID, "AKIA123");
    assert.equal(options.env.AWS_SECRET_ACCESS_KEY, "secret");
    for (const name of ["AWS_SESSION_TOKEN", "AWS_PROFILE", "AWS_DEFAULT_PROFILE"]) assert.equal(options.env[name], undefined);
  }
  assert.deepEqual(calls[0][1].slice(0, 6), ["sts", "get-caller-identity", "--output", "text", "--query", "Arn"]);
});

test("rejected environment credentials never invoke login", () => {
  const calls = [];
  const client = createAws({ env: { AWS_ACCESS_KEY_ID: "ASIA123", AWS_SECRET_ACCESS_KEY: "secret", AWS_SESSION_TOKEN: "token" }, run: (...args) => { calls.push(args); throw new Error("rejected"); } });
  assert.throws(() => client.ensureSession(), /Vault → Configure AWS/);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][2].env.AWS_SESSION_TOKEN, "token");
});

test("local session failure falls back to login and then SSO", () => {
  const calls = [];
  const client = createAws({ env: { AWS_ACCESS_KEY_ID: "  ", AWS_SECRET_ACCESS_KEY: "" }, run: (_command, args, options) => {
    calls.push(args);
    assert.equal(options.env.AWS_ACCESS_KEY_ID, undefined);
    if (calls.length <= 2) throw new Error("unavailable");
  } });
  client.ensureSession();
  assert.deepEqual(calls.map(args => args.slice(0, 2)), [["sts", "get-caller-identity"], ["login", "--remote"], ["sso", "login"], ["sts", "get-caller-identity"]]);
});
