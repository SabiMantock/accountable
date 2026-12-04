"""Checks on the code and docs themselves, for what tests of behavior can't see."""

import ast
import json
import os
import re

import pytest

from backend.settings import ROOT


def _unused_imports(source: str) -> list[str]:
    tree = ast.parse(source)
    imported: dict[str, int] = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                imported[(alias.asname or alias.name).split(".")[0]] = node.lineno
        elif isinstance(node, ast.ImportFrom):
            for alias in node.names:
                imported[alias.asname or alias.name] = node.lineno
    used = {node.id for node in ast.walk(tree) if isinstance(node, ast.Name)}
    # Names used only inside string annotations still count.
    used |= {
        name
        for node in ast.walk(tree)
        if isinstance(node, ast.Constant) and isinstance(node.value, str)
        for name in re.findall(r"\w+", node.value)
    }
    return [f"line {line}: {name}" for name, line in imported.items() if name not in used]


def test_no_module_imports_what_it_doesnt_use():
    """An import left behind after a change, such as TestClient in test_cli.py."""
    found = {}
    for path in sorted((ROOT / "backend").rglob("*.py")):
        if path.name == "__init__.py":
            continue  # imports there are the package's own names
        unused = _unused_imports(path.read_text())
        if unused:
            found[str(path.relative_to(ROOT))] = unused
    assert found == {}


def test_every_spec_requirement_is_traced_in_a_plan():
    """Every requirement ID in the spec (docs/spec.md and the area files in docs/specs/) has a row
    in the Traceability table of the plan for the change that added it, in docs/changes/<branch name>/plan.md.
    Between Design and Plan, the Stop hook sets ACCOUNTABLE_BEFORE_PLAN, since plan.md comes at the next step;
    npm run check and CI never set it."""
    spec_files = [ROOT / "docs" / "spec.md", *sorted((ROOT / "docs" / "specs").glob("*.md"))]
    spec = "\n".join(path.read_text() for path in spec_files)
    plans = sorted((ROOT / "docs" / "changes").glob("*/plan.md"))
    assert plans, "no docs/changes/*/plan.md found"
    traced = "\n".join(plan.read_text() for plan in plans)
    ids = sorted(set(re.findall(r"\*\*([A-Z0-9]+-[0-9]+)\*\*", spec)))
    assert len(ids) >= 79
    untraced = [i for i in ids if f"| {i} |" not in traced]
    if untraced and os.environ.get("ACCOUNTABLE_BEFORE_PLAN"):
        pytest.skip(f"plan.md isn't written yet: {len(untraced)} IDs untraced")
    assert untraced == []


def test_every_tool_the_coding_agent_runs_names_its_version():
    """An npx package in .mcp.json without an exact version, such as @playwright/mcp@latest,
    runs each new release with the developer's permissions, unreviewed."""
    servers = json.loads((ROOT / ".mcp.json").read_text())["mcpServers"]
    unpinned = []
    for name, server in servers.items():
        if server.get("command") != "npx":
            continue
        package = next(arg for arg in server["args"] if not arg.startswith("-"))
        # A name, scoped or not, then @ and an exact version such as 0.0.85.
        if not re.fullmatch(r"(@[\w.-]+/)?[\w.-]+@\d+\.\d+\.\d+(-[\w.]+)?", package):
            unpinned.append(f"{name}: {package}")
    assert servers and unpinned == []
