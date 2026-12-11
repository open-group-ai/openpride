# Tasks

Keep one permanent file per task: `prompts/tasks/<stable-name>.md`. Status belongs in its header; files do not move between status folders.

Follow the [canonical lifecycle](https://github.com/open-group-ai/prompts/blob/main/AGENTS.md#mandatory-task-lifecycle--github-handoff). Task state lives on this repository's default branch. Use `pending`, `active`, `blocked` or `completed`, plus OWNER, UPDATED, DONE, NEXT, BLOCKER and REF.

Discover pending tasks without reading their bodies:

```sh
rg -l '^STATUS: pending$' prompts/tasks -g '*.md'
```

Read the selected task's requirements and current handoff. Claim with a fresh file SHA and confirm remote ownership before work. Use the shared [taskctl.py](https://github.com/open-group-ai/prompts/blob/main/tools/taskctl.py) when available.

Preserve original requirements, issue IDs and references. Replace current handoffs; Git retains committed history. Existing retained context is historical; the top state block is authoritative. Update only affected Shared Drive reports.
