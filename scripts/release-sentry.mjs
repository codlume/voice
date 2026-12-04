import { execFileSync } from "node:child_process";
import { parseVersion } from "./release-version.mjs";

export function sentryRelease(channel, version) {
  if (!["stable", "nightly"].includes(channel) || !version) {
    throw new Error("RELEASE_CHANNEL and RELEASE_VERSION are required");
  }
  if ((channel === "stable") !== (parseVersion(version).nightly === null)) {
    throw new Error("Release version does not match channel");
  }
  return { release: `voice@${version}`, environment: channel };
}

const steps = {
  create: ({ release }) => ["releases", "new", release],
  finalize: ({ release }) => ["releases", "finalize", release],
  deploy: ({ release, environment }) => [
    "deploys",
    "new",
    "--release",
    release,
    "--env",
    environment,
  ],
};

const runSentryCli = (args) => {
  execFileSync("pnpm", ["exec", "sentry-cli", ...args], { stdio: "inherit" });
};

// sentry-cli reads SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT from the environment.
export function sentryCli(args, { env = process.env, exec = runSentryCli } = {}) {
  const command = ["sentry-cli", ...args].join(" ");
  if (!env.SENTRY_AUTH_TOKEN) {
    console.log(`SENTRY_AUTH_TOKEN is not set; skipping ${command}`);
    return;
  }
  for (const name of ["SENTRY_ORG", "SENTRY_PROJECT"]) {
    if (!env[name]) throw new Error(`${name} is required when SENTRY_AUTH_TOKEN is set`);
  }
  if (env.SENTRY_DRY_RUN === "1") {
    console.log(`dry run: ${command}`);
    return;
  }
  exec(args);
}

export function sentryStep(step, { env = process.env, exec = runSentryCli } = {}) {
  if (!Object.hasOwn(steps, step)) {
    throw new Error(`Expected a Sentry step: ${Object.keys(steps).join(", ")}`);
  }
  const target = sentryRelease(env.RELEASE_CHANNEL, env.RELEASE_VERSION);
  sentryCli(steps[step](target), { env, exec });
}

if (process.argv[1]?.endsWith("/release-sentry.mjs")) {
  sentryStep(process.argv[2]);
}
