import assert from "node:assert/strict";
import { test } from "node:test";
import { sentryRelease, sentryStep } from "./release-sentry.mjs";

const credentials = { SENTRY_AUTH_TOKEN: "token", SENTRY_ORG: "org", SENTRY_PROJECT: "project" };

function recorder() {
  const calls = [];
  return { calls, exec: (args) => calls.push(args) };
}

test("a Stable build creates, finalizes, and deploys voice@<version> to the stable environment", () => {
  const { calls, exec } = recorder();
  const env = { ...credentials, RELEASE_CHANNEL: "stable", RELEASE_VERSION: "0.21.0" };
  for (const step of ["create", "finalize", "deploy"]) sentryStep(step, { env, exec });
  assert.deepEqual(calls, [
    ["releases", "new", "voice@0.21.0"],
    ["releases", "finalize", "voice@0.21.0"],
    ["deploys", "new", "--release", "voice@0.21.0", "--env", "stable"],
  ]);
});

test("a Nightly deploys to the nightly environment", () => {
  assert.deepEqual(sentryRelease("nightly", "0.21.1-nightly.20261204.312"), {
    release: "voice@0.21.1-nightly.20261204.312",
    environment: "nightly",
  });
  const { calls, exec } = recorder();
  const env = {
    ...credentials,
    RELEASE_CHANNEL: "nightly",
    RELEASE_VERSION: "0.21.1-nightly.20261204.312",
  };
  sentryStep("deploy", { env, exec });
  assert.deepEqual(calls, [
    ["deploys", "new", "--release", "voice@0.21.1-nightly.20261204.312", "--env", "nightly"],
  ]);
});

test("rejects a version outside its channel and an unknown step", () => {
  const { calls, exec } = recorder();
  for (const [channel, version] of [
    ["stable", "0.21.1-nightly.20261204.312"],
    ["nightly", "0.21.0"],
    ["beta", "0.21.0"],
  ]) {
    const env = { ...credentials, RELEASE_CHANNEL: channel, RELEASE_VERSION: version };
    assert.throws(() => sentryStep("create", { env, exec }));
  }
  assert.throws(() => sentryStep("upload", { env: { ...credentials }, exec }));
  assert.deepEqual(calls, []);
});

test("skips every step without an auth token and requires org and project with one", () => {
  const { calls, exec } = recorder();
  const release = { RELEASE_CHANNEL: "stable", RELEASE_VERSION: "0.21.0" };
  for (const step of ["create", "finalize", "deploy"]) sentryStep(step, { env: release, exec });
  const env = { ...release, SENTRY_AUTH_TOKEN: "token", SENTRY_ORG: "org" };
  assert.throws(() => sentryStep("create", { env, exec }), /SENTRY_PROJECT/);
  assert.deepEqual(calls, []);
});
