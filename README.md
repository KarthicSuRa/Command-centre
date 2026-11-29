# Command Centre

Your personal AI workforce, under your control. Opus plans from short hints, the official CLIs do the
work (Antigravity, Claude Code, OpenCode), and **nothing runs until you say go**, from your phone,
the dashboard or the terminal.

```
 you (Telegram · dashboard · cc)  ──hint──▶  Opus planner (Claude Code + cc MCP)
        ▲   go / yes / drop                        │ proposes task cards
        │                                           ▼
   notifications  ◀── events ──  dispatcher ◀── tasks/ (proposed → approved by you)
                                     │ git worktree per task, time budget, checks
                                     ▼
              agy (accounts A/B/C) · claude -p · opencode · you (human tasks)
```

## What's in v0.1

| Part | What it does |
| --- | --- |
| `projects/` | One card per project: data class, repo path, Google account, checks |
| `tasks/` + `approvals/` | Task files Opus writes; approvals only you can sign |
| `src/mcp/server.js` | `cc` MCP server for the planner: read everything, **propose** tasks. No approve tool. |
| `src/dispatcher/` | Runs approved tasks in git worktrees, with budgets, checks and a branch per task. Never pushes. |
| `src/bot/` | Telegram bot: short commands and Go/Drop buttons; free text goes to Opus |
| `src/web/` | Dashboard PWA: board, task graph, capacity gauges, activity |
| `config/` | Pools (reset clocks), workers (CLI commands), routing and budgets |
| `.claude/` | Planner skill, reviewer and log-reader subagents, deny rules |

## How work flows (v0.4)

1. Opus turns your hint into task cards (it can fan out reading to Haiku `researcher` subagents).
2. You approve. The dispatcher starts the task on the right subscription, in its own worktree.
3. The worker runs, then your project's checks run.
4. **Sonnet reviews** the diff against the task's "done when" list.
5. If checks fail or the reviewer asks for a fix, the worker gets **one automatic retry** with that feedback.
6. Still failing? **Haiku explains why** in two sentences, and the task comes to you.

Model tiers: Opus plans · Sonnet reviews and takes the hardest code · Haiku explains failures and does
routine work on client code · Gemini (Antigravity) is the main coder · OpenCode free covers your own
projects. Change any of this in `config/settings.yaml` (`loop`, `routing`, `routing_fallback`).

The **Live** view shows it happening: work flowing You → Opus → dispatcher → each subscription →
review → done, agents glowing while busy, the worker's output streaming in a console, the dependency
graph, and efficiency numbers (first-try pass rate, fixes made by the loop, average run time, Claude
spend against your monthly credit, spend per model).

## Safety model

- **Approval is cryptographic, not polite.** An approval is an HMAC of the task's content, signed with a
  key in `~/.config/command-centre/approval.key`. The planner and workers never get that key (it is
  stripped from their environment and denied in `.claude/settings.json`). Any edit to a task voids its
  approval. Forged approval files fail verification.
- **Risky words need a second yes.** Tasks mentioning deploy, push, migrate, `rm -rf` or `DROP TABLE` are
  marked high-risk and need `yes <n>`.
- **Workers can't reach main.** Each task runs in its own git worktree on branch `cc/Tn`. The dispatcher
  commits there and stops. Merging is yours.
- **Client code never goes to free models.** `data_class: client` projects refuse the `opencode-free` worker.

## Setup (laptop or Oracle VM)

Requires Node 20+, git, and the CLIs you use, each signed in once.

```bash
git clone <your repo> ~/command-centre && cd ~/command-centre
npm install
node src/cli.js init            # creates the approval key and .mcp.json
npm link                        # optional: makes `cc` available everywhere
```

1. **Projects:** in `projects/*.md` set `repo:` (absolute path), `google_account:` and `checks:`.
2. **Reset clocks:** in `config/pools.yaml` set each weekly reset day/time (Claude: `/usage`;
   Antigravity: its quota screen) and the Jio expiry dates.
3. **Sign the workers in, once each:**
   ```bash
   claude                                  # Pro login (official CLI)
   HOME=~/.cc-homes/agy-a agy              # Google account A
   HOME=~/.cc-homes/agy-b agy              # Google account B
   HOME=~/.cc-homes/agy-c agy              # Google account C
   opencode                                # free Zen models, no login needed
   ```
   Then check each CLI's flags against `config/workers.yaml` (`claude --help`, `agy --help`,
   `opencode run --help`). CLIs change often; only those arg lists need editing.
4. **Accounts, no terminal needed:** open **Settings → Subscriptions** and press **Connect** on
   Claude and on each Google account. A window opens on that computer and the official program
   (`claude` / `agy`) runs its own browser sign-in; the dashboard never sees the login. Then press
   **Turn on live usage** so Claude Code reports your 5-hour and weekly usage (same as
   `node src/cli.js setup claude-statusline`). Signing in over SSH still needs the command shown
   under "Signing in over SSH instead?".
5. **Run:** `node src/cli.js up`, then open http://127.0.0.1:7878. Everything above (reset days,
   end dates, projects, repo paths, Google accounts, review and fix settings) can also be changed
   on the dashboard's **Settings** page.

### Three Google accounts

Antigravity keeps one login per Windows user, so only **account A** runs automatically (through
`agy`). **Accounts B and C** each work in their own Antigravity IDE window:

1. Copy your Antigravity IDE shortcut, and in **Properties → Target** add
   `--user-data-dir="%USERPROFILE%\.ag-profiles\B"` (or `C`). Open it and sign in with that account.
2. In **Settings → Projects**, set each project's Google account. Projects on B or C get an
   **Add to IDE B/C** button: it writes `.agents/mcp_config.json` in that repo (kept out of git) so
   the IDE agent can reach its queue.
3. Open the project in that window and tell the agent: *work through my Command Centre queue*.
   It takes each approved task, works on branch `cc/Tn`, commits and reports back; checks and the
   Sonnet review then run as usual, and a requested fix goes back to the same window.

Each account works only on its own projects, in a session you start.

### OpenCode

Settings → OpenCode: **Install OpenCode** (npm), pick a free model (the list is read live, with
each model's data policy), and **Try it**. Free models only ever touch your own projects.

See `docs/COMPLIANCE.md` for how each Anthropic and Google rule is respected.

### Windows

Use Command Prompt or PowerShell. `~` doesn't work in Command Prompt; use `%USERPROFILE%`.

```bat
cd %USERPROFILE%
git clone https://github.com/KarthicSuRa/Command-centre.git command-centre
cd command-centre
npm install
node src\cli.js init
node src\cli.js up
```

Sign the Antigravity accounts in with a separate profile folder each:

```bat
set HOME=%USERPROFILE%\.cc-homes\agy-a& set USERPROFILE=%USERPROFILE%\.cc-homes\agy-a& agy
```

(Open a new window for each account, since that command changes the window's profile path.)

### Phone access

- **Dashboard:** `tailscale serve --bg 7878` on the host, then open the Tailscale URL on your phone and
  "Add to Home Screen". Set `CC_WEB_TOKEN` in `.env` and open `/?token=...` once per device.
- **Telegram:** create a bot with @BotFather, get your id from @userinfobot, and put both in `.env`
  (see `.env.example`). Only your id is answered.
  If the bot stays silent, run `node src/cli.js doctor` (or Settings → Test Telegram): it checks the file, token, ID and sends you a test message.
- **Planner from the phone:** run `claude remote-control` in this folder and open the session in the
  Claude app, or leave `planner.mode: headless` so Telegram hints start a one-shot Opus run
  (this uses your normal Claude Pro limits).

### 24/7 on the Oracle Always Free VM

```bash
sudo apt install -y git nodejs npm         # or use nvm for Node 20+
curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up
# clone, npm install, cc init, sign in the CLIs as above, then:
mkdir -p ~/.config/systemd/user && cp deploy/systemd/command-centre.service ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable --now command-centre
sudo loginctl enable-linger $USER
```

## Try it with sample tasks

`node src/cli.js demo` puts nine sample tasks on the board (never run), and `node src/cli.js demo clear` removes them.

## Daily use

Say what you need in a line; Opus replies with task cards.

| You say | What happens |
| --- | --- |
| `Pulse: add Slack alerts for failed SOM orders` | Opus plans (any text that isn't a command) |
| `go` / `go 12` | Approve all proposed, or one |
| `yes 12` | Second confirmation for a risky task |
| `edit 12: use the webhook` | Opus revises; approval resets |
| `drop 12` · `accept 12` · `retry 12` · `show 12` | Manage a task |
| `status` · `capacity` | What's happening, what's left before each reset |
| `fill antigravity-b` | Opus proposes useful work for a pool before it resets |
| `usage claude 40` | Record usage you saw in `/usage` or the Antigravity quota screen |
| `pause` · `resume` | Stop or restart dispatching |

The same words work in the dashboard's command box and as `cc <words>` in a terminal.

Reviewing work: `git -C <repo> log cc/T12`, `git -C <repo> diff main...cc/T12`, then merge yourself.
Accept the task when you're happy.

## Tests

`npm test` runs 29 tests covering the approval gate, data-class guard, dispatcher, MCP surface and
bot commands and the dashboard API.

## Roadmap

- v0.2: `ccusage` reporter for Claude usage; per-pool usage history on the dashboard.
- v0.3: reviewer subagent runs automatically on high-risk tasks before they reach you.
- v0.4: voice notes in Telegram, transcribed on the host.
