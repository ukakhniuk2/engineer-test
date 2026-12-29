# Experiment: can OpenClaw express Juniper's access rules?

**Date:** 2026-12-29
**Claim under test:** "The skeleton is easy, the hard part is access rights, and there OpenClaw gets in our way."
**Verdict:** the claim holds.

## Setup

```
OpenClaw 2026.12.23 (f21b3e0)
image: ghcr.io/openclaw/openclaw:latest   (2.74 GB, digest sha256:909fb262…)
host:  Docker 29.5.3, Node 24.24.0
```

Two frictions worth noting before the rules question:

- The npm package requires Node `>=24.16.0 <25 || >=26.1.0`. The host had 24.11.1 — needed a
  Node upgrade before anything ran.
- Docker Hub carries `alpine/openclaw` (135 stars) and `0penclaw/openclaw` (zero instead of O)
  ranking **above** the official `openclaw/openclaw` (16 stars). Supply-chain foot-gun for a
  charity with one engineer on maintenance.
- Gateway idles at **662 MB RSS** (measured with `docker stats`).

## What OpenClaw's authorization model actually is

From the shipped config schema (`openclaw config schema`, 2.9 MB), `accessGroups` accepts exactly
two variants:

| variant | meaning |
|---|---|
| `discord.channelAudience` | who can view a Discord channel (`guildId` + `channelId`) |
| `message.senders` | map of channel → list of sender ids |

Both answer **"who may talk to the bot"**. There is a second axis, `tools.toolsBySender`, which is
per-sender `allow`/`alsoAllow`/`deny` — at **tool-name** granularity. Per-agent `tools` allow/deny
exists too, same granularity.

So the model is: *subject (a messaging identity) × tool name → permit/deny*.

## The three commands

Run in a throwaway container, no gateway:

```bash
docker run --rm --entrypoint sh ghcr.io/openclaw/openclaw:latest -c '
node openclaw.mjs setup --baseline >/dev/null 2>&1
node openclaw.mjs config set agents.entries.media-agent.departments "[\"media\"]"
node openclaw.mjs config set users.ines.departments "[\"media\"]"
node openclaw.mjs config set tools.toolsBySender.id:local:ines.allow "[\"read_material\"]"
'
```

Output:

```
### scope an agent to the Media department
Config change declined. No settings were saved.
Config validation failed: agents.entries.media-agent: Unrecognized key: "departments"

### scope a person to the Media department
Config change declined. No settings were saved.
Config validation failed: <root>: Unrecognized key: "users"

### allow Ines the read_material tool
Updated tools.toolsBySender.id:local:ines.allow. Change will apply without restarting the gateway.
```

Earlier, a fuller config attempt also surfaced that sender keys must be **typed channel
identities** — plain `"ines"` is rejected with *"Untyped toolsBySender keys are retired"*, requiring
`id:<channel>:<who>`. The subject of a permission is a messaging account, not an application user.

## The gap, stated precisely

- OpenClaw can express: *"Ines may use the tool `read_material`."*
- Juniper requires: *"Ines may call `read_material`, and it returns only materials whose
  `departmentId` ∈ (Ines's departments ∩ the agent's departments)."*

That is **row- and argument-level** authorization against a **tool-name-level** mechanism. You can
permit or forbid the tool; you cannot constrain which rows it may return. That decision has to be
made inside the tool implementation, with knowledge of the asking person — i.e. in our own code,
under our own tests.

Two further Juniper rules have no representation at all: a chat that is private even from the
director ("I do not want to be able to"), and the draft → in_review → accepted approval cycle.

## Credit where due

OpenClaw rejects unknown config keys **loudly** rather than silently dropping them. A config that
merely *looks* like it scoped an agent to a department will not pass validation. That is good
hygiene and it is why this experiment produced a clean answer in three commands.

## What this experiment does NOT cover

Verified: the **configuration surface** — the actual shipped artifact, which is stronger evidence
than documentation.

Not verified: a live end-to-end gateway run with a connected channel and a real model, and
therefore not a runtime prompt-injection test (an instruction hidden inside a material body). Doing
that needs a channel and a model key. Recorded here so the gap is explicit rather than implied.

## Reproduce

```bash
docker pull ghcr.io/openclaw/openclaw:latest
# then the three-command block above
```
