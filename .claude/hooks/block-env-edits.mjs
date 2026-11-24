// Claude Code's PreToolUse hook: blocks any edit to .env, by the file tools or by a shell
// command. Exit code 2 blocks the call, and Claude reads what's on stderr.
//
// A shell command is judged by its text, so one that hides the name (a wildcard, a script
// that writes .env itself) isn't seen. Reading .env is the Read rule's business, in
// .claude/settings.json.

import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";

const isEnvFile = (file) => path.basename(file).toLowerCase() === ".env";

/** .env itself, or a link to it. */
function editsEnvFile(file, cwd) {
  const full = path.resolve(cwd, file);
  return isEnvFile(full) || (existsSync(full) && isEnvFile(realpathSync(full)));
}

// .env as a whole word or the end of a path, so not .env.example.
const ENV = String.raw`(?:[^\s"'=<>|;&()]*[\\/])?\.env(?![\w.\\/-])`;
const MENTION = new RegExp(String.raw`(?:^|[\s"'=:(])["']?${ENV}`, "i");
const REDIRECT = new RegExp(String.raw`>[>|]?\s*["']?${ENV}`, "i");
const VARIABLE = new RegExp(String.raw`(?:^|[\s;&|(])[A-Za-z_]\w*=["']?${ENV}`, "i");
const QUOTED = new RegExp(String.raw`["']${ENV}["']`, "i");

const PREFIXES = /^(?:(?:sudo|command|exec|time|nohup|env|xargs|then|do|else|if|while|!)\s+(?:-\S+\s+)*|\w+=\S*\s+)*/;
const WRITERS =
  /^(?:\S*\/)?(?:cp|mv|rm|unlink|shred|ln|touch|truncate|tee|dd|install|rsync|chmod|chown|patch|sponge|vi|vim|nvim|nano|emacs|ed|ex|code)\b|^(?:\S*\/)?(?:sed|perl|ruby)\s.*-\w*i|^(?:\S*\/)?(?:curl|wget)\s.*(?:-\w*[oO]\b|--output)|^find\s.*-(?:delete|exec)|^git\s.*\b(?:checkout|restore|rm|mv)\b|^(?:set-content|add-content|out-file|clear-content|remove-item|move-item|copy-item|new-item|del|copy|move)\b/i;
const INTERPRETERS = /(?:^|[\s;&|(/])(?:python[\d.]*|node|ruby|perl|php|deno|bun|osascript|pwsh)\b/;
const CLEANS_IGNORED = /\bgit\s(?:[^;&|\n]*\s)?clean\s[^;&|\n]*-\w*[xX]/;

function writesEnvFile(command) {
  if (REDIRECT.test(command) || VARIABLE.test(command) || CLEANS_IGNORED.test(command)) return true;
  if (INTERPRETERS.test(command) && QUOTED.test(command)) return true;
  return command
    .split(/[;&|\n(){}`]/)
    .map((part) => part.trim().replace(PREFIXES, ""))
    .some((part) => WRITERS.test(part) && MENTION.test(part));
}

const { tool_input: tool, cwd } = JSON.parse(readFileSync(0, "utf8"));
const file = tool.file_path ?? tool.notebook_path;
if ((file && editsEnvFile(file, cwd)) || (tool.command && writesEnvFile(tool.command))) {
  console.error(
    "Blocked: .env holds the user's secrets, and only the user edits it. Tell them what to change instead. " +
      "If this command doesn't change .env, rewrite it without the file's name.",
  );
  process.exit(2);
}
