# Compliance check

Last checked: 29 November 2026, against the official pages linked below. Re-check when a vendor
changes its terms; both Anthropic and Google changed theirs several times in 2026.

## Claude (Pro subscription)

| Rule (official source) | How the Command Centre complies |
| --- | --- |
| OAuth sign-in is for Claude Code and Anthropic's own apps; third parties may not offer Claude login, route requests through Pro credentials for others, or collect, store or intermediate Claude credentials or session tokens. ([Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)) | Every Claude run is the unmodified `claude` program, signed in by you through Anthropic's own flow. No code here reads `~/.claude` credentials, calls Anthropic directly, or shares the login. |
| Signing in to the unmodified Claude Code binary with your own subscription is allowed, including where it's hosted. (same page) | Runs on your laptop or your own VM, for you only. |
| Advertised Pro limits assume ordinary, individual use of Claude Code and the Agent SDK. (same page) | You approve every task; one Claude run at a time; no continuous background loop. |
| Signed in with your Claude plan, `claude -p` and the Agent SDK draw from your normal subscription limits. The separate Agent SDK credit announced for 15 June 2026 was paused and never started. ([Agent SDK with your plan](https://support.claude.com/en/articles/15036540), updates of 15 June and 7 October 2026) | Every Claude worker is in the `claude` pool and shares your Pro 5-hour and weekly limits. Background runs pause before the last 30% of your week (Settings: "Keep for my own Claude use"), using the status-line numbers. |
| The monthly API credits from 7 October 2026 are for Max, Ultra and Team only; Pro isn't eligible. ([Monthly API credits](https://support.claude.com/en/articles/17154008)) | Not used. The "$" figure on the Live view is the API-price value Claude Code reports per run, included in Pro, not a charge. |
| Hitting a Pro limit only costs money if you turned on extra usage. | Keep extra usage off in your Claude settings: then a limit just means waiting for the reset. |
| Status-line scripts receive `rate_limits.five_hour` / `seven_day` (`used_percentage`, `resets_at`) for Pro/Max. ([Status line](https://code.claude.com/docs/en/statusline)) | `src/reporters/claude-statusline.js` is a status-line script; it records only what Claude Code hands it. |

Not used, on purpose: community status lines and trackers that read the Claude credentials file
to call a usage endpoint. That is exactly the credential reuse the rules prohibit.

## Antigravity (three Google AI Pro accounts)

| Rule / guidance | How the Command Centre complies |
| --- | --- |
| Headless mode is documented: `agy -p`, `--output-format json|stream-json`, cached credentials from an interactive sign-in; actions needing approval are soft-denied. ([Headless mode](https://antigravity.google/docs/cli/headless)) | Workers run `agy -p … --output-format json` and read the documented `status`, `response` and `usage` fields. Never `--dangerously-skip-permissions`. |
| Model quota is shown by the CLI's `/usage` (alias `/quota`) in an interactive panel; there is no official read-only quota API yet. ([/usage](https://antigravity.google/docs/cli/commands/usage)) | You type the % from `/usage` into the dashboard. Per-run token counts come from the official JSON output. |
| Forum guidance on Clause 6 of the Antigravity Additional Terms: spawning the unmodified `agy` is fine if the orchestrator never reads, extracts, stores or reuses OAuth tokens/cookies/session credentials, and never calls or reimplements Antigravity's backend directly. Personal AI Pro is for individual, human-driven use; avoid concurrent, rapid or continuous unattended runs. ([forum thread](https://discuss.ai.google.dev/t/is-orchestrating-the-official-agy-cli-headless-mode-from-paperclip-allowed-on-a-personal-google-ai-pro-account/184785)) | No token access of any kind. One run at a time per account, 90 s pause between runs, every run approved by you, no endless loop. |

**Caveat:** that forum reply shows no Google staff badge, so treat it as guidance, not a ruling. If
you want certainty, ask Google support, quoting "spawning the unmodified agy binary in headless mode
from a personal, local orchestrator".

Not used, on purpose: `antigravity-usage`, CCS and similar tools that log in with your Google
account or reuse the IDE's connection to read quota. They work by reusing your login.

**Gray area:** Google's answers describe running `agy` on your own machine. A VM that only you use
(Oracle Always Free) is the closest cloud equivalent but isn't explicitly covered. For zero doubt,
run the `agy` workers on your laptop or a home PC.

## Connect buttons (Settings)

**Connect** starts the official `claude auth login` or `agy` in a new window on the same machine;
the vendor's own browser flow finishes the sign-in and stores it in the vendor's own place. The
dashboard never receives, relays or stores a code or token. That's why remote sign-in (where you'd
paste a code back) is left to a terminal: relaying it through the dashboard would be intermediating
credentials. **Check sign-in** only asks `claude auth status` for yes/no and, for Antigravity,
looks for a successful run.

**Three Google accounts (superseded, see below):** Antigravity stores its login in the OS keyring (Windows Credential
Manager). Each account runs with its own profile folder, but if the keyring entry is shared, all
three would end up on the last account you signed in. After connecting A, B and C, run one small
task on each and check its account in `/usage`. If they collapse into one, the official fix is a
separate Windows user per Google account (or signing out and back in between accounts).

## Three Google accounts: how they're used

| Guidance (Google forum replies; none carry a staff badge) | How the Command Centre complies |
| --- | --- |
| Switching between two active, paid accounts you own to manage token usage is not a ToS violation. ([thread](https://discuss.ai.google.dev/t/there-are-problems-if-i-get-the-google-ai-pro-subscription-on-my-secondary-google-account/174002)) | All three accounts are yours and paid. |
| An orchestrator cycling several Pro accounts to get around quota, pool capacity or spread tasks is not allowed; automated multiplexing risks suspension. ([thread](https://discuss.ai.google.dev/t/one-person-several-paid-google-ai-pro-accounts-may-a-local-orchestrator-use-them-with-the-official-agy-cli/185460)) | No rotation and no automated driving of B or C. Only account A runs headless. B and C work in Google's own IDE, in sessions you start, each on a fixed set of its own projects; their agent pulls an approved task over MCP (a documented IDE feature). A project never moves to another account because one ran out. |

Separate IDE windows use the IDE's `--user-data-dir` option; no third-party account switcher, no
keyring edits, nothing reads Google tokens.

## OpenCode free models

Some free Zen models may use your data to improve the model during the free period; others are
zero-retention. Settings shows each model's policy (from opencode.ai/docs/zen) and defaults to a
zero-retention one. Projects
marked `client` can never use `opencode-free`; routine client work falls back to Claude Haiku.
OpenCode is never signed in with your Claude or Google accounts (also prohibited by both vendors).

## Things to keep doing

- Don't add tools that ask for your Claude or Google login, or that read their credential files.
- Keep `max_parallel: 1` and the run gap on personal plans; don't turn the dispatcher into a 24/7 loop.
- Keep human approval on: it's both your control and your evidence of individual use.
