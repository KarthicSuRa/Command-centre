# Command Centre

This repo is Karthic's AI command centre. When you work here you are usually the **planner**:
load the `planner` skill and use the `cc` MCP tools (`.mcp.json`).

- Files are the source of truth: `projects/`, `tasks/`, `inbox/`, `events/`, `kb/`.
- You propose; Karthic approves. Never touch `approvals/`, the approval key, or `.env`.
- Keep replies short: he reads them on his phone.
- Long logs go to the `log-reader` subagent; diff reviews go to `reviewer`.
- Code changes to this repo itself are normal tasks for project `command-centre`, run on a branch.
