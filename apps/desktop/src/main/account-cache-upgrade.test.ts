import {
  USER,
  GRACE,
  electron,
  http,
  json,
  signedIn,
  client,
  snapshotAccount,
  requests,
  writeCachedIdentity,
} from "./account-client.test-harness.ts";
import { expect, test } from "vite-plus/test";
import { authSessionStored } from "./account-storage.ts";

test("deletion refuses a cached identity the cookie does not belong to and shows the cookie's account", async () => {
  http.answer = () => signedIn("beta-token", GRACE);
  await client("nightly").checkAuthSession(new AbortController().signal);
  writeCachedIdentity(USER);
  http.answer = () => {
    throw new TypeError("offline");
  };
  const auth = client("nightly");
  const h = snapshotAccount(auth);
  await h.account.restore();
  expect(h.state).toEqual({ kind: "signedIn", ...USER });

  http.sent = [];
  http.answer = (url) => {
    if (url.endsWith("/get-session"))
      return json({ user: GRACE, session: { token: "beta-token" } });
    if (url.endsWith("/delete-user")) return json({ success: true, message: "User deleted" });
    throw new Error("Unexpected auth endpoint");
  };
  h.account.requestDeletion();
  await h.account.confirmDeletion();
  expect(requests()).toEqual([["/api/auth/get-session", "better-auth.session_token=beta-token"]]);
  expect(h.state).toEqual({
    kind: "signedIn",
    ...GRACE,
    notice: `Voice is signed in as ${GRACE.email}, so it did not delete ${USER.email}.`,
  });
  expect(auth.cachedUser()).toEqual(GRACE);
  expect(authSessionStored(electron.state.userData, "nightly")).toBe(true);

  h.account.requestDeletion();
  await h.account.confirmDeletion();
  expect(h.state).toEqual({ kind: "signedOut" });
  expect(requests()).toEqual([
    ["/api/auth/get-session", "better-auth.session_token=beta-token"],
    ["/api/auth/get-session", "better-auth.session_token=beta-token"],
    ["/api/auth/delete-user", "better-auth.session_token=beta-token"],
  ]);
  expect(authSessionStored(electron.state.userData, "nightly")).toBe(false);
  h.account.dispose();
});

test.each([
  ["a non-string id", { ...USER, id: 42 }],
  ["no id", { name: USER.name, email: USER.email }],
])("a cached identity with %s is not read back", (_, cached) => {
  writeCachedIdentity(cached);
  expect(client("nightly").cachedUser()).toBeNull();
});

test.each([
  ["Mateusz Hadryś", "Mateusz", "Hadryś"],
  ["Plato", "Plato", ""],
  [" Ada King Lovelace ", "Ada", "King Lovelace"],
])(
  "an identity cached before first and last names splits %j at its first space, as the API did",
  (name, firstName, lastName) => {
    writeCachedIdentity({ id: USER.id, name, email: USER.email });
    expect(client("nightly").cachedUser()).toEqual({
      id: USER.id,
      name,
      firstName,
      lastName,
      email: USER.email,
    });
  },
);

test("a cached first and last name are read as they are, not split again", () => {
  const sartre = { ...USER, name: "Jean Paul Sartre", firstName: "Jean Paul", lastName: "Sartre" };
  writeCachedIdentity(sartre);
  expect(client("nightly").cachedUser()).toEqual(sartre);
});
