# Subscription transports: terms check

Each subscription transport CodeCoach uses gets an entry here before it's enabled. An entry records the vendor's own wording, with links and the date it was checked, and is re-checked at the start of every stage that uses it. Secondary sources (blogs, tutorials) can prompt a check but never settle one.

## Claude Code, headless, on the owner's Pro/Max plan (development only)

**Checked on:** 2026-12-21, against Claude Code 2.1.353, on the owner's Pro plan.
**Used by:** stage 1b (`packages/providers/src/subscriptions/claude-code.ts`), the `codecoach` CLI and the eval runner.
**Verdict:** allowed for the owner's own development and evaluation of CodeCoach on their own machine. **Not allowed** to be offered to students, teams or anyone else.

### 1. The owner's own use is within the terms
- Anthropic says subscription sign-in covers this mode: "when you're signed in with your Claude plan, the Claude Agent SDK and `claude -p` still draw from your subscription limits" ([Use the Claude Agent SDK with your Claude plan](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan)).
- The limit on it: "Advertised usage limits for Pro, Max, and Ultra plans assume ordinary, individual usage of Claude Code and the Agent SDK." Subscription OAuth "is designed to support ordinary use of Claude Code and other native Anthropic applications" ([Claude Code legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)).
- The Consumer Terms forbid automated access except through an API key or where Anthropic explicitly permits it ([Legal Center](https://www.anthropic.com/legal)). Anthropic's own documentation of `claude -p` on a plan (above, and [Run Claude Code programmatically](https://code.claude.com/docs/en/headless)) is that explicit permission, for the unmodified Claude Code binary signed in by the account holder.
- **How CodeCoach stays inside "ordinary, individual usage":**
  - one person runs it, interactively or as small eval runs on demand, with no CI or scheduled runs;
  - it uses the unmodified `claude` binary, signed in by the owner, and CodeCoach never reads, stores or reuses Claude Code's tokens;
  - eval runs are sized to the usage windows (smoke subset first; the runner stops cleanly at a "rejected" rate-limit event and resumes later), never parallelized to get around limits.

### 2. How usage limits apply
- Pro and Max have a five-hour session limit and a weekly limit, shared across Claude and Claude Code ([Use Claude Code with your Pro, Max, or Ultra plan](https://support.claude.com/en/articles/11145838-use-claude-code-with-your-pro-max-or-ultra-plan)). `claude -p` draws from the same limits; each turn's `rate_limit_event` reports the five-hour and seven-day utilization, which the CLI shows in `/cost`.
- **The "separate monthly credit from June 15, 2026" claim** (a secondary source cited in stage 1b §4.6) **does not hold today.** Anthropic's support page says: "Update June 15, 2026: We've paused the previously-announced changes to Claude Agent SDK usage. For now, nothing has changed: Claude Agent SDK, `claude -p`, and third-party app usage still draw from your subscription limits."
- **Monthly API credits** (Max, Ultra and Team, from the October 7, 2026 update) apply only when the SDK or `claude -p` runs with an API key from a linked Console organization, not with plan sign-in. CodeCoach never uses that path: it would be API spending, which is off by project policy, and the child process runs with `ANTHROPIC_API_KEY` and related variables removed. (Anthropic warns that a set `ANTHROPIC_API_KEY` makes Claude Code bill the key instead of the subscription.)

### 3. Never offered to students or other teams
- "Anthropic does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users", and "developers may not collect, store, or intermediate Claude.ai credentials or session tokens" ([legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)).
- "Unless previously approved, Anthropic does not allow third party developers to offer claude.ai login or rate limits for their products, including agents built on the Claude Agent SDK" ([Agent SDK overview](https://code.claude.com/docs/en/agent-sdk/overview)).
- So this transport is not shipped in the extension or desktop app, and nobody but the owner uses it. A Claude path for students needs Anthropic's approval (stage 6). Until then, students use their own subscription runtimes (Copilot, Codex, Gemini CLI), each with its own entry here.
- One more reason: Claude Code adds the signed-in account's email to the context it sends (stage 1b §4.7). That's acceptable for the owner's own use and not for anyone else's.

### Re-check triggers
Re-check this entry at the start of each stage that uses it, when Claude Code's major/minor version changes in a way that touches auth or `-p`, or when Anthropic posts an update on the Agent SDK plan-usage page.
