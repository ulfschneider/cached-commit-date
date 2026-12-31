// The tests use temporary repositories
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import ccd, { clearCache, commitDate } from "../index.mjs";

const day = (number) => `2026-01-0${number}T12:00:00.000Z`;

function setup(t) {
  clearCache();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "commit-date-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const folder = path.join(root, "work");
  fs.mkdirSync(folder);
  const git = (args, env) =>
    execFileSync("git", args, {
      cwd: folder,
      encoding: "utf8",
      stdio: "pipe",
      env: { ...process.env, ...env },
    });
  git(["init", "--quiet", "--initial-branch=main"]);
  git(["config", "user.name", "Test"]);
  git(["config", "user.email", "test@example.com"]);
  git(["config", "commit.gpgsign", "false"]);

  const file = (name) => path.join(folder, name);
  const write = (name, text) => {
    fs.mkdirSync(path.dirname(file(name)), { recursive: true });
    fs.writeFileSync(file(name), text);
  };
  const commit = (number, ...args) => {
    git(["add", "--all"]);
    git(["commit", "--quiet", "--message=Test", ...args], {
      GIT_AUTHOR_DATE: day(number),
      GIT_COMMITTER_DATE: day(number),
    });
  };
  const date = (name) => commitDate(file(name))?.toISOString() ?? null;
  return { root, folder, git, file, write, commit, date };
}

test("gives the date of the latest commit of each file", (t) => {
  const repo = setup(t);
  repo.write("a.md", "1");
  repo.write("posts/b.md", "1");
  repo.commit(1);
  repo.write("a.md", "2");
  repo.commit(2);
  assert.equal(repo.date("a.md"), day(2));
  assert.equal(repo.date("posts/b.md"), day(1));
});

test("gives null without a commit", (t) => {
  const repo = setup(t);
  repo.write("new.md", "1");
  assert.equal(repo.date("new.md"), null, "repository without commits");
  repo.write("deleted.md", "1");
  repo.commit(1);
  fs.rmSync(repo.file("deleted.md"));
  repo.write("other.md", "1");
  clearCache();
  assert.equal(repo.date("new.md"), day(1));
  assert.equal(repo.date("other.md"), null, "file that is not committed");
  assert.equal(repo.date("deleted.md"), null, "file that does not exist");
  assert.equal(repo.date("no/folder/a.md"), null, "folder that does not exist");
  fs.writeFileSync(path.join(repo.root, "outside.md"), "1");
  assert.equal(commitDate(path.join(repo.root, "outside.md")), null);
  assert.equal(commitDate(undefined), null);
});

test("keeps the dates until the cache is cleared", (t) => {
  const repo = setup(t);
  repo.write("a.md", "1");
  repo.commit(1);
  assert.equal(repo.date("a.md"), day(1));
  commitDate(repo.file("a.md")).setFullYear(1999);
  repo.write("a.md", "2");
  repo.commit(2);
  assert.equal(repo.date("a.md"), day(1));
  clearCache();
  assert.equal(repo.date("a.md"), day(2));
});

test("calls git only once per folder and repository", (t) => {
  const repo = setup(t);
  for (let i = 0; i < 20; i++) {
    repo.write(`posts/${i}.md`, "1");
  }
  repo.commit(1);
  assert.equal(repo.date("posts/0.md"), day(1));
  // git is not found any more
  const { PATH } = process.env;
  t.after(() => (process.env.PATH = PATH));
  process.env.PATH = "";
  for (let i = 0; i < 20; i++) {
    assert.equal(repo.date(`posts/${i}.md`), day(1));
  }
});

test("works with special characters in names", (t) => {
  const repo = setup(t);
  const names = ["with space.md", 'quote".md', "ümläut/ä.md", "-dash.md", "emoji 🎉.md"];
  for (const name of names) {
    repo.write(name, "1");
  }
  repo.commit(1);
  for (const name of names) {
    assert.equal(repo.date(name), day(1), name);
  }
});

test("works with relative paths and symbolic links", (t) => {
  const repo = setup(t);
  repo.write("posts/a.md", "1");
  repo.commit(1);
  const relative = path.relative(process.cwd(), repo.file("posts/a.md"));
  assert.equal(commitDate(relative).toISOString(), day(1));
  const link = path.join(repo.root, "link");
  fs.symlinkSync(repo.file("posts"), link);
  assert.equal(commitDate(path.join(link, "a.md")).toISOString(), day(1));
});

test("gives the date of a folder", (t) => {
  const repo = setup(t);
  repo.write("posts/2026/a.md", "1");
  repo.commit(1);
  repo.write("posts/b.md", "1");
  repo.commit(2);
  repo.write("c.md", "1");
  repo.commit(3);
  assert.equal(repo.date("posts/2026"), day(1));
  assert.equal(repo.date("posts"), day(2));
  assert.equal(repo.date("."), day(3));
});

test("a merge only counts for the files it changes", (t) => {
  const repo = setup(t);
  repo.write("conflict.md", "1");
  repo.commit(1);
  repo.git(["switch", "--quiet", "--create", "side"]);
  repo.write("conflict.md", "side");
  repo.write("side.md", "1");
  repo.commit(2);
  repo.git(["switch", "--quiet", "main"]);
  repo.write("conflict.md", "main");
  repo.commit(3);
  assert.throws(() => repo.git(["merge", "--quiet", "side"]));
  repo.write("conflict.md", "both");
  repo.commit(4);
  assert.equal(repo.date("conflict.md"), day(4));
  assert.equal(repo.date("side.md"), day(2));
});

test("is independent of the git configuration", (t) => {
  const repo = setup(t);
  repo.git(["config", "log.showRoot", "false"]);
  repo.git(["config", "diff.relative", "true"]);
  repo.git(["config", "log.showSignature", "true"]);
  repo.write("ä/a.md", "1");
  repo.commit(1);
  assert.equal(repo.date("ä/a.md"), day(1));
});

test("handles more than one repository", (t) => {
  const repo = setup(t);
  const first = repo.file("a.md");
  repo.write("a.md", "1");
  repo.commit(1);
  const other = setup(t);
  other.write("a.md", "1");
  other.commit(2);
  assert.equal(commitDate(first).toISOString(), day(1));
  assert.equal(other.date("a.md"), day(2));
});

test("tells once when git can not be used", (t) => {
  const repo = setup(t);
  repo.write("a.md", "1");
  const warn = t.mock.method(console, "warn", () => {});
  const { PATH } = process.env;
  t.after(() => (process.env.PATH = PATH));
  process.env.PATH = "";
  assert.equal(repo.date("a.md"), null);
  assert.equal(repo.date("a.md"), null);
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /because git failed/);
});

test("can be imported and required like before", () => {
  const required = createRequire(import.meta.url)("../index.mjs");
  assert.equal(required.commitDate, commitDate);
  assert.equal(required.clearCache, clearCache);
  assert.equal(ccd.commitDate, commitDate);
  assert.equal(ccd.clearCache, clearCache);
});
