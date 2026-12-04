// Claude Code's PreToolUse hook: blocks a shell command that runs Python itself (python,
// python3, python3.12, .venv/bin/python) instead of through uv, as docs/STANDARDS.md asks.
// Exit code 2 blocks the call, and Claude reads what's on stderr.
//
// It looks at the first word of each command in the line. Quoted text and heredoc bodies are
// data, so a commit message or a file being written that mentions python3 goes through. A
// command run inside another, such as bash -c "python3 ...", isn't seen.

import { readFileSync } from "node:fs";

const PYTHON = /^(?:\S*\/)?python(?:\d+(?:\.\d+)*)?$/;
const PREFIXES =
  /^(?:(?:sudo|command|exec|time|nohup|env|xargs|then|do|else|if|while|until|!)\s+(?:-\S+\s+)*|timeout\s+(?:-\S+\s+)*\S+\s+|\w+=\S*\s+)*/;
const HEREDOC = /(?<!<)<<-?\s*(["']?)([\w.-]+)\1/g;

/** The line without the bodies of its heredocs. */
function withoutHeredocs(command) {
  const kept = [];
  const ends = [];
  for (const line of command.split("\n")) {
    if (ends.length > 0) {
      if (line.replace(/^\t+/, "") === ends[0]) ends.shift();
      continue;
    }
    kept.push(line);
    for (const match of line.matchAll(HEREDOC)) ends.push(match[2]);
  }
  return kept.join("\n");
}

function runsPython(command) {
  return withoutHeredocs(command)
    .replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, "''")
    .split(/\|\||&&|\$\(|[;|&\n(){}`]/)
    .map((part) => part.trim().replace(PREFIXES, "").split(/\s+/)[0])
    .some((word) => PYTHON.test(word));
}

const { tool_input: tool } = JSON.parse(readFileSync(0, "utf8"));
if (typeof tool?.command === "string" && runsPython(tool.command)) {
  console.error(
    "Blocked: docs/STANDARDS.md says to run Python through uv, never python3. Use `uv run python ...`, or " +
      "`uv run --no-project python ...` for a script outside the project. To change a file, use Edit or Write.",
  );
  process.exit(2);
}
