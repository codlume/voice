import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  asarProblems,
  HELPER_ENTITLEMENTS,
  HOSTILE_LAUNCH_ARGUMENTS,
  packagedAppProblems,
  REQUIRED_FUSES,
  RUNTIME_EXTERNALS,
} from "./release-check-app.mjs";

const refusedLaunch = (argument) => ({
  argument,
  status: 1,
  signal: null,
  output: "[voice] refusing launch arguments " + argument + "\n",
});

const compliant = {
  fuses: {
    ...REQUIRED_FUSES,
    EnableCookieEncryption: false,
    GrantFileProtocolExtraPrivileges: true,
  },
  helperEntitlements: [...HELPER_ENTITLEMENTS],
  signatures: {
    app: { team: "TEAM123456", runtime: true },
    helper: { team: "TEAM123456", runtime: true },
  },
  launches: HOSTILE_LAUNCH_ARGUMENTS.map(refusedLaunch),
};

test("a packaged app with the required fuses and helper entitlements passes", () => {
  assert.deepEqual(packagedAppProblems(compliant), []);
});

test("an enabled RunAsNode fuse is the only problem reported", () => {
  const problems = packagedAppProblems({
    ...compliant,
    fuses: { ...compliant.fuses, RunAsNode: true },
  });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /RunAsNode/);
});

test("a fuse missing from the wire is a problem", () => {
  const { OnlyLoadAppFromAsar: _, ...fuses } = compliant.fuses;
  assert.deepEqual(packagedAppProblems({ ...compliant, fuses }), [
    "fuse OnlyLoadAppFromAsar is missing, expected true",
  ]);
});

test("a helper entitlement beyond audio input and calendars is a problem", () => {
  assert.deepEqual(
    packagedAppProblems({
      ...compliant,
      helperEntitlements: [...HELPER_ENTITLEMENTS, "com.apple.security.cs.allow-jit"],
    }),
    ["voice-helper has unexpected entitlement com.apple.security.cs.allow-jit"],
  );
});

test("a helper without the audio input or calendars entitlement is a problem", () => {
  assert.deepEqual(packagedAppProblems({ ...compliant, helperEntitlements: [] }), [
    "voice-helper lacks entitlement com.apple.security.device.audio-input",
    "voice-helper lacks entitlement com.apple.security.personal-information.calendars",
  ]);
});

test("an ad hoc helper inside a Developer ID app is a problem", () => {
  assert.deepEqual(
    packagedAppProblems({
      ...compliant,
      signatures: { ...compliant.signatures, helper: { team: null, runtime: false } },
    }),
    ["voice-helper is ad hoc or unsigned", "voice-helper lacks the hardened runtime"],
  );
});

test("an app without a Developer ID team is a problem", () => {
  const unsigned = { team: null, runtime: false };
  assert.deepEqual(
    packagedAppProblems({ ...compliant, signatures: { app: unsigned, helper: unsigned } }),
    ["Voice.app has no team identifier", "voice-helper lacks the hardened runtime"],
  );
});

test("the hostile launch list covers every Chromium switch the audit used", () => {
  for (const argument of [
    "--remote-debugging-port=0",
    "--remote-debugging-pipe",
    "--gpu-launcher=/usr/bin/true",
    "--renderer-cmd-prefix=/usr/bin/true",
    "--utility-cmd-prefix=/usr/bin/true",
    "--browser-subprocess-path=/usr/bin/true",
    "-remote-debugging-port=0",
  ]) {
    assert.ok(HOSTILE_LAUNCH_ARGUMENTS.includes(argument), `${argument} is launched`);
  }
});

test("a hostile launch that exited 0 is a problem", () => {
  const launches = compliant.launches.map((launch) =>
    launch.argument === "--gpu-launcher=/usr/bin/true" ? { ...launch, status: 0 } : launch,
  );
  assert.deepEqual(packagedAppProblems({ ...compliant, launches }), [
    "Voice.app launched with --gpu-launcher=/usr/bin/true exited 0, expected 1",
  ]);
});

test("a hostile launch that ran until the check killed it is a problem", () => {
  const launches = compliant.launches.map((launch) =>
    launch.argument === "--remote-debugging-pipe"
      ? { ...launch, status: null, signal: "SIGKILL" }
      : launch,
  );
  assert.deepEqual(packagedAppProblems({ ...compliant, launches }), [
    "Voice.app launched with --remote-debugging-pipe ended by SIGKILL instead of exiting 1",
  ]);
});

test("a hostile launch that opened a DevTools server is a problem even if it then exited 1", () => {
  const launches = compliant.launches.map((launch) =>
    launch.argument === "-remote-debugging-port=0"
      ? { ...launch, output: "DevTools listening on ws://127.0.0.1:52187/devtools/browser/x\n" }
      : launch,
  );
  assert.deepEqual(packagedAppProblems({ ...compliant, launches }), [
    "Voice.app launched with -remote-debugging-port=0 opened a DevTools server",
  ]);
});

function leanAsar() {
  const manifests = {
    "node_modules/electron-updater/package.json": {
      dependencies: { "fs-extra": "10", semver: "7" },
    },
    "node_modules/fs-extra/package.json": { dependencies: { "graceful-fs": "4" } },
    "node_modules/graceful-fs/package.json": {},
    "node_modules/semver/package.json": {},
    "node_modules/node-llama-cpp/package.json": {
      dependencies: { "fs-extra": "11" },
      optionalDependencies: {
        "@node-llama-cpp/mac-arm64-metal": "3",
        "@node-llama-cpp/win-x64": "3",
      },
    },
    "node_modules/node-llama-cpp/node_modules/fs-extra/package.json": {
      dependencies: { "graceful-fs": "4" },
    },
    "node_modules/@node-llama-cpp/mac-arm64-metal/package.json": {},
  };
  const files = [
    "package.json",
    "dist-electron/main.cjs",
    "dist/renderer/hub.html",
    ...Object.keys(manifests),
    "node_modules/semver/bin/semver.js",
    "node_modules/semver/internal/package.json",
  ];
  return { files, readManifest: (file) => manifests[file] };
}

test("an asar holding only the runtime externals and their dependency closure passes", () => {
  const { files, readManifest } = leanAsar();
  assert.deepEqual(asarProblems(files, readManifest), []);
});

test("a package outside the runtime closure is a problem, named by its path", () => {
  const { files, readManifest } = leanAsar();
  assert.deepEqual(
    asarProblems(
      [...files, "node_modules/effect/package.json", "node_modules/effect/index.js"],
      (file) => (file === "node_modules/effect/package.json" ? {} : readManifest(file)),
    ),
    [`app.asar ships node_modules/effect, which ${RUNTIME_EXTERNALS.join(" and ")} do not need`],
  );
});

test("a source map anywhere in the asar is a problem", () => {
  const { files, readManifest } = leanAsar();
  assert.deepEqual(
    asarProblems(
      [...files, "dist-electron/main.cjs.map", "dist/renderer/hub.js.map"],
      readManifest,
    ),
    ["app.asar ships 2 source maps, such as dist-electron/main.cjs.map"],
  );
});

test("a missing runtime external is a problem", () => {
  const { files, readManifest } = leanAsar();
  assert.deepEqual(
    asarProblems(
      files.filter((file) => !file.includes("node-llama-cpp/")),
      readManifest,
    ),
    ["app.asar lacks runtime external node-llama-cpp"],
  );
});

test("a missing dependency of a runtime external is a problem", () => {
  const { files, readManifest } = leanAsar();
  assert.deepEqual(
    asarProblems(
      files.filter((file) => !file.startsWith("node_modules/graceful-fs/")),
      readManifest,
    ),
    [
      "app.asar lacks graceful-fs, which node_modules/fs-extra needs",
      "app.asar lacks graceful-fs, which node_modules/node-llama-cpp/node_modules/fs-extra needs",
    ],
  );
});

test("the desktop app depends on exactly the runtime externals", () => {
  const manifest = JSON.parse(
    readFileSync(new URL("../apps/desktop/package.json", import.meta.url), "utf8"),
  );
  assert.deepEqual(Object.keys(manifest.dependencies).toSorted(), RUNTIME_EXTERNALS.toSorted());
});
