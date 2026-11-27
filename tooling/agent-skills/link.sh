#!/usr/bin/env bash
# Links the vendored skills into .claude/skills so Claude Code loads them. Local only: .claude is git-ignored.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
mkdir -p "$ROOT/.claude/skills"
for d in "$ROOT"/tooling/agent-skills/*/; do
  n="$(basename "$d")"
  [ -f "$d/SKILL.md" ] && ln -sfn "../../tooling/agent-skills/$n" "$ROOT/.claude/skills/$n"
done
ls -1 "$ROOT/.claude/skills"
