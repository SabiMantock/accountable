// Claude Code's PreToolUse hook for the reviewer subagent, set in .claude/agents/reviewer.md:
// a shell command goes through only if it just reads, such as git diff, git log, git show,
// grep or ls. Exit code 2 blocks the call, and Claude reads what's on stderr.
//
// It reads the command the way a shell would and refuses what it can't be sure of: a command
// that isn't in READERS below, one run inside another ($(...), backticks or a subshell), a
// redirect into a file, a variable set in front of a command, and the flags that make a reader
// write or run something. A mention of .env is refused too, since only the user reads it. A
// command that hides a name, with a wildcard for example, isn't seen.

import { readFileSync } from "node:fs";

class Refused extends Error {}

const ANY = () => null;
const unless = (flag, why) => (args) => (args.some((arg) => flag.test(arg)) ? why : null);

const GIT_READERS = new Set([
  "blame",
  "cat-file",
  "cherry",
  "describe",
  "diff",
  "diff-tree",
  "for-each-ref",
  "grep",
  "log",
  "ls-files",
  "ls-tree",
  "merge-base",
  "name-rev",
  "range-diff",
  "rev-list",
  "rev-parse",
  "shortlog",
  "show",
  "show-branch",
  "show-ref",
  "status",
  "whatchanged",
]);
// --output writes the diff to a file, and -O opens git grep's matches in another program.
const GIT_WRITES = /^(?:--output(?:=|$)|-O|--open-files-in-pager)/;
const GIT_OPTIONS = new Set(["--no-pager", "-P", "--no-optional-locks"]);

// git branch and git tag make, rename or delete unless they only list.
const LISTING_FLAGS = {
  branch: new Set(["-a", "--all", "-r", "--remotes", "-v", "-vv", "--verbose", "-l", "--list", "--show-current"]),
  tag: new Set(["-l", "--list", "-n", "-i", "--ignore-case"]),
};
const LISTING_VALUES = /^--(?:sort|format|contains|no-contains|merged|no-merged|points-at|color|column)=/;
const OPTIONAL_VALUE = new Set(["--contains", "--no-contains", "--merged", "--no-merged", "--points-at"]);

function onlyLists(args, flags) {
  const patterns = args.includes("-l") || args.includes("--list");
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (OPTIONAL_VALUE.has(arg)) {
      if (args[i + 1] !== undefined && !args[i + 1].startsWith("-")) i++;
    } else if (!(flags.has(arg) || LISTING_VALUES.test(arg) || /^-n\d+$/.test(arg))) {
      if (arg.startsWith("-") || !patterns) return false;
    }
  }
  return true;
}

function checkGit(args) {
  let i = 0;
  while (GIT_OPTIONS.has(args[i]) || args[i] === "-C") i += args[i] === "-C" ? 2 : 1;
  const [command, ...rest] = args.slice(i);
  if (command === undefined) return "git needs a command";
  if (command.startsWith("-")) return `git ${command} before the command can change what git runs`;
  if (rest.some((arg) => GIT_WRITES.test(arg))) return `git ${command} writes a file or runs a program with that flag`;
  if (GIT_READERS.has(command)) return null;
  if (command === "branch" || command === "tag") {
    return onlyLists(rest, LISTING_FLAGS[command]) ? null : `git ${command} can only list here`;
  }
  if (command === "stash") return ["list", "show"].includes(rest[0]) ? null : "git stash can only list or show here";
  return `git ${command} isn't one of the git commands that only read`;
}

/** Each command the reviewer may run, with a check on its arguments: null lets it through, text says why not. */
const READERS = new Map([
  ...["basename", "cat", "cd", "cmp", "comm", "cut", "diff", "dirname", "du", "echo", "egrep", "fgrep", "grep"].map(
    (name) => [name, ANY],
  ),
  ...["head", "jq", "ls", "nl", "printf", "pwd", "realpath", "stat", "tail", "tr", "wc", "which"].map((name) => [
    name,
    ANY,
  ]),
  ["find", unless(/^-(?:exec|execdir|ok|okdir|delete|fprint0?|fprintf|fls)$/, "find runs or deletes with that flag")],
  ["rg", unless(/^--pre(?:=|$)/, "rg --pre runs a program on each file")],
  ["sort", unless(/^(?:-[^-]*o|--output)/, "sort -o writes a file")],
  ["tree", unless(/^-o$/, "tree -o writes a file")],
  ["uniq", (args) => (args.filter((arg) => !arg.startsWith("-")).length > 1 ? "uniq writes to its second file" : null)],
  ["git", checkGit],
]);

// .env, or .env.local and the like, but not .env.example.
const ENV_FILE = /(?:^|[\\/=:])\.env(?:\.(?!example$)[^\\/]*)?$/i;

/** Reads a redirect starting at `>` (or `&>`) and returns where it ends. Only /dev/null and another stream pass. */
function readRedirect(line, start) {
  let i = line[start] === "&" ? start + 2 : start + 1;
  if (line[i] === ">" || line[i] === "|") i++;
  if (line[i] === "(") throw new Refused("it runs a command inside another");
  while (line[i] === " " || line[i] === "\t") i++;
  if (line[i] === "&") {
    while (/[\d-]/.test(line[i + 1] ?? "")) i++;
    return i;
  }
  let target = "";
  while (i < line.length && !/[\s;|&<>()]/.test(line[i])) target += line[i++];
  if (target.replace(/["']/g, "") !== "/dev/null") throw new Refused("it writes to a file");
  return i - 1;
}

/** Splits a command line into simple commands, each a list of words, the way a shell would read it. */
function commandsIn(line) {
  const commands = [[]];
  let word = null;
  let quote = null;
  const endWord = () => {
    if (word !== null) commands.at(-1).push(word);
    word = null;
  };
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const next = line[i + 1];
    if (quote === "'") {
      if (char === "'") quote = null;
      else word += char;
      continue;
    }
    if (char === "`" || (char === "$" && next === "(")) throw new Refused("it runs a command inside another");
    if (quote === '"') {
      if (char === '"') quote = null;
      else word += char === "\\" && next !== undefined ? line[++i] : char;
    } else if (char === "'" || char === '"') {
      quote = char;
      word ??= "";
    } else if (char === "\\") {
      word = (word ?? "") + (line[++i] ?? "");
    } else if (char === "(" || char === ")") {
      throw new Refused("it runs a subshell");
    } else if (char === ">" || (char === "&" && next === ">")) {
      if (word !== null && /^\d+$/.test(word)) word = null;
      endWord();
      i = readRedirect(line, i);
    } else if (char === "<") {
      if (next === "(") throw new Refused("it runs a command inside another");
      endWord();
    } else if (char === "#" && word === null) {
      while (i < line.length && line[i + 1] !== "\n") i++;
    } else if (/[;|&\n]/.test(char)) {
      endWord();
      commands.push([]);
    } else if (/\s/.test(char)) {
      endWord();
    } else {
      word = (word ?? "") + char;
    }
  }
  if (quote !== null) throw new Refused("it has a quote that isn't closed");
  endWord();
  return commands.filter((words) => words.length > 0);
}

/** Why the command can't run, or null if it only reads. */
function whyRefused(line) {
  try {
    for (const [name, ...args] of commandsIn(line)) {
      if (/^[A-Za-z_]\w*=/.test(name)) return "it sets a variable in front of a command";
      if ([name, ...args].some((word) => ENV_FILE.test(word))) return "it names .env, which only the user reads";
      const check = READERS.get(name);
      if (check === undefined) return `${name} isn't one of the commands that only read`;
      const why = check(args);
      if (why !== null) return why;
    }
    return null;
  } catch (error) {
    if (error instanceof Refused) return error.message;
    throw error;
  }
}

const { tool_input: tool } = JSON.parse(readFileSync(0, "utf8"));
const why = typeof tool?.command === "string" ? whyRefused(tool.command) : null;
if (why !== null) {
  console.error(
    `Blocked: the reviewer only reads, and ${why}. Read files with Read, Grep and Glob, and use git diff, ` +
      "git log, git show, git status, grep, rg, ls, find, cat, head, tail, wc or sort for the rest. " +
      "If the review needs something else run, put it under Couldn't check in the report.",
  );
  process.exit(2);
}
