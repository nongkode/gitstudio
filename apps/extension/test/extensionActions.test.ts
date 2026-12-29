// Modified for the nongkode/gitstudio fork: this file is new.
// contrib/extensionActions: when a contributed button shows, and what a commit
// step can do to the commit (cancel it, change its message, ask for a push).

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import Module from "node:module";
import { join } from "node:path";

type Resolver = { _resolveFilename: (request: unknown, ...rest: unknown[]) => string };
const resolver = Module as unknown as Resolver;
const resolve = resolver._resolveFilename;
resolver._resolveFilename = function (request: unknown, ...rest: unknown[]) {
  return request === "vscode" ? join(__dirname, "vscodeStub.cjs") : resolve.call(this, request, ...rest);
};

/* eslint-disable @typescript-eslint/no-require-imports -- loaded after the stand-in is in place */
const vscode = require("vscode");
const { registerDialogHost } = require("../src/ui/dialogs") as typeof import("../src/ui/dialogs");
const { ExtensionActions } = require("../src/contrib/extensionActions") as typeof import("../src/contrib/extensionActions");
/* eslint-enable @typescript-eslint/no-require-imports */

let clipboard = "";
let confirmed = false;
let calls: { command: string; arg: any }[] = [];
let results: Record<string, (arg: any) => unknown> = {};

vscode.commands.executeCommand = async (command: string, arg: unknown) => {
  calls.push({ command, arg });
  return results[command]?.(arg);
};
registerDialogHost({ show: async () => (confirmed ? { value: "ok" } : undefined) });
vscode.env.clipboard = { readText: async () => clipboard };

beforeEach(() => {
  clipboard = "";
  confirmed = false;
  calls = [];
  results = {};
});

/** An instance that has read these contributions. */
function load(actions: object[], handlers: object[] = []) {
  vscode.extensions.all = [
    { id: "test.ext", packageJSON: { contributes: { "gitstudio.actions": actions, "gitstudio.commitHandlers": handlers } } },
  ];
  const instance = new ExtensionActions();
  instance.start();
  return instance;
}

const action = (id: string, extra: object = {}) => ({ id, label: id, command: `${id}.run`, ...extra });
const ids = (x: InstanceType<typeof ExtensionActions>) => x.rendered().map((a) => a.id);
const none = { hasRepo: false, hasChanges: false, hasStaged: false };
const clean = { hasRepo: true, hasChanges: false, hasStaged: false };
const dirty = { hasRepo: true, hasChanges: true, hasStaged: false };
const staged = { hasRepo: true, hasChanges: true, hasStaged: true };

test("a noRepo button shows only without a repository, the other slots only with one", () => {
  const x = load([action("a", { slot: "noRepo" }), action("b", { slot: "commit" }), action("c", { slot: "toolbar" })]);
  x.setFacts(none);
  assert.deepEqual(ids(x), ["a"]);
  x.setFacts(clean);
  assert.deepEqual(ids(x), ["b", "c"]);
});

test("each when condition is evaluated, and all of them must hold", () => {
  const x = load([
    action("changes", { when: "hasChanges" }),
    action("clean", { when: ["noChanges"] }),
    action("staged", { when: ["hasRepo", "hasStaged"] }),
    action("never", { when: ["hasChanges", "noChanges"] }),
    action("empty", { slot: "noRepo", when: ["noRepo"] }),
  ]);
  x.setFacts(none);
  assert.deepEqual(ids(x), ["empty"]);
  x.setFacts(clean);
  assert.deepEqual(ids(x), ["clean"]);
  x.setFacts(dirty);
  assert.deepEqual(ids(x), ["changes"]);
  x.setFacts(staged);
  assert.deepEqual(ids(x), ["changes", "staged"]);
});

test("clipboardHasGitUrl follows the clipboard when the view is shown", async () => {
  const x = load([action("clone", { slot: "noRepo", when: ["clipboardHasGitUrl"] })]);
  const shown = async (text: string) => {
    clipboard = text;
    x.viewShown();
    await new Promise((r) => setImmediate(r));
    return ids(x);
  };
  assert.deepEqual(await shown("https://github.com/owner/repo"), ["clone"]);
  assert.deepEqual(await shown("just some text"), []);
  assert.deepEqual(await shown("git@example.com:owner/repo.git"), ["clone"]);
});

test("incomplete entries are dropped; order sorts; setState hides and relabels", () => {
  const x = load([action("late", { order: 20 }), { id: "no-command", label: "x" }, action("early", { order: 1 })]);
  x.setFacts(clean);
  assert.deepEqual(ids(x), ["early", "late"]);
  let fired = 0;
  x.onDidChange(() => fired++);
  x.api.setState("early", { visible: false });
  x.api.setState("late", { label: "3 files", badge: "3", disabled: true });
  assert.equal(fired, 2);
  assert.deepEqual(ids(x), ["late"]);
  const [late] = x.rendered();
  assert.deepEqual([late.label, late.badge, late.disabled], ["3 files", "3", true]);
});

const ctx = { repoRoot: "/repo", message: "original", amend: false, push: false };
const handlers = [{ command: "first" }, { command: "second" }];

test("with no answer the commit goes on unchanged", async () => {
  const x = load([], handlers);
  assert.equal(x.hasCommitHandlers, true);
  assert.deepEqual(await x.beforeCommit(ctx), { message: "original", push: false });
  assert.deepEqual(calls.map((c) => c.command), ["first", "second"]);
});

test("a handler changes the message and push, and the next one sees them", async () => {
  results.first = () => ({ message: "changed", push: true });
  results.second = () => ({ message: "   " }); // blank is not a message
  const x = load([], handlers);
  assert.deepEqual(await x.beforeCommit(ctx), { message: "changed", push: true });
  assert.deepEqual(calls[1].arg, { ...ctx, message: "changed", push: true });
});

test("cancel stops the commit and the handlers after it", async () => {
  results.first = () => ({ action: "cancel" });
  const x = load([], handlers);
  assert.equal(await x.beforeCommit(ctx), undefined);
  assert.deepEqual(calls.map((c) => c.command), ["first"]);
});

test("a failing handler cancels unless the user commits anyway", async () => {
  results.first = () => {
    throw new Error("boom");
  };
  const x = load([], handlers);
  assert.equal(await x.beforeCommit(ctx), undefined);
  confirmed = true;
  assert.deepEqual(await x.beforeCommit(ctx), { message: "original", push: false });
});
