import { execFileSync } from "node:child_process";

const region = "eu-west-2";
const vault = "Settings → Security → Vault → Configure AWS";

export function createAws({ cwd, env = process.env, run = execFileSync } = {}) {
  const childEnv = { ...env };
  const key = (childEnv.AWS_ACCESS_KEY_ID || "").trim();
  const secret = (childEnv.AWS_SECRET_ACCESS_KEY || "").trim();
  if (Boolean(key) !== Boolean(secret)) {
    throw new Error(`Configure both aws-deploy-access-key-id and aws-deploy-secret-access-key in ${vault}.`);
  }
  if (key) {
    childEnv.AWS_ACCESS_KEY_ID = key;
    childEnv.AWS_SECRET_ACCESS_KEY = secret;
    if (!key.startsWith("ASIA")) {
      delete childEnv.AWS_SESSION_TOKEN;
      delete childEnv.AWS_PROFILE;
      delete childEnv.AWS_DEFAULT_PROFILE;
    }
  } else {
    delete childEnv.AWS_ACCESS_KEY_ID;
    delete childEnv.AWS_SECRET_ACCESS_KEY;
  }
  function aws(args, stdio = "inherit") {
    return run("aws", [...args, "--region", region], { cwd, env: childEnv, stdio, windowsHide: true });
  }
  function verify() {
    aws(["sts", "get-caller-identity", "--output", "text", "--query", "Arn"], "ignore");
  }
  function ensureSession() {
    try {
      verify();
    } catch (error) {
      if (key) throw new Error(`AWS rejected the environment credentials. Check ${vault}.`, { cause: error });
      console.log("AWS authentication required. Complete the local AWS login.");
      try {
        aws(["login", "--remote"]);
      } catch {
        aws(["sso", "login", "--use-device-code", "--no-browser"]);
      }
      verify();
    }
    console.log(`AWS authentication verified using ${key ? "environment credentials" : "the local AWS CLI session"}.`);
  }
  return { aws, ensureSession };
}
