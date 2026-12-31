import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PACKAGE_NAME = "cached-commit-date";

// Everything is asked from git only once, until clearCache is called
const locations = new Map(); // folder => { root, prefix }, or null when it is not in a repository
const histories = new Map(); // root of a repository => Map of path => seconds

function git(folder, ...args) {
  return execFileSync("git", args, {
    cwd: folder,
    encoding: "utf8",
    env: { ...process.env, LC_ALL: "C" }, // to be able to compare the error messages
    maxBuffer: Infinity,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function warn(folder, err) {
  const reason = err.stderr?.trim() || err.message;
  console.warn(
    `[${PACKAGE_NAME}] No commit dates for ${folder}, because git failed: ${reason}`,
  );
}

/**
 * Git knows a file by its path inside of the repository. Asking git for it,
 * instead of calculating it, also works with symbolic links and submodules.
 */
function locate(folder) {
  if (!locations.has(folder)) {
    let location = null;
    try {
      const [root, prefix] = git(
        folder,
        "rev-parse",
        "--show-toplevel",
        "--show-prefix",
      ).split("\n");
      location = { root, prefix };
    } catch (err) {
      if (!err.stderr?.includes("not a git repository")) {
        warn(folder, err);
      }
    }
    locations.set(folder, location);
  }
  return locations.get(folder);
}

/**
 * Reads the dates of all files with a single git command, which takes about as long
 * as asking for a few files one by one.
 */
function readHistory(root) {
  const history = new Map();
  let output;
  try {
    output = git(
      root,
      "-c",
      "log.showRoot=true", // otherwise the first commit could be without files
      "log",
      "-z", // paths are separated by NUL and not quoted
      "-c", // merge commits only have the files that were changed by the merge itself
      "--name-only",
      "--no-renames",
      "--no-relative",
      "--no-show-signature",
      "--format=/%at", // paths never start with a slash, therefore it marks a commit
    );
  } catch (err) {
    if (!err.stderr?.includes("does not have any commits yet")) {
      warn(root, err);
    }
    return history;
  }

  let seconds;
  for (const entry of output.split("\0")) {
    if (entry.startsWith("/")) {
      seconds = Number(entry.slice(1));
      continue;
    }
    // the newest commit comes first, therefore the first date of a path is the right one
    let name = entry.replace(/^\n/, "");
    while (name && !history.has(name)) {
      history.set(name, seconds);
      // a folder has the date of its latest file, and the root has an empty name
      name = name.slice(0, Math.max(name.lastIndexOf("/"), 0));
      if (!name && !history.has("")) {
        history.set("", seconds);
      }
    }
  }
  return history;
}

/**
 * Get the date of the latest commit of a file or folder.
 * @param {String} filePath Absolute, or relative to the current working directory
 * @returns {Date|null} The date, or null if the file does not exist or is not committed
 */
export function commitDate(filePath) {
  if (!filePath) {
    return null;
  }
  const fullPath = path.resolve(filePath);
  const stats = fs.statSync(fullPath, { throwIfNoEntry: false });
  if (!stats) {
    return null;
  }

  const isFolder = stats.isDirectory();
  const location = locate(isFolder ? fullPath : path.dirname(fullPath));
  if (!location) {
    return null;
  }

  const { root, prefix } = location;
  if (!histories.has(root)) {
    histories.set(root, readHistory(root));
  }
  const history = histories.get(root);
  const name = isFolder
    ? prefix.replace(/\/$/, "")
    : prefix + path.basename(fullPath);
  // macOS can give an ä as two characters, but git stores it as one
  const seconds = history.get(name) ?? history.get(name.normalize("NFC"));
  return seconds === undefined ? null : new Date(seconds * 1000);
}

/**
 * Forget all dates, to get the dates of new commits.
 */
export function clearCache() {
  locations.clear();
  histories.clear();
}

export default { commitDate, clearCache };
