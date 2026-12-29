# Decision: build our own core

**Recommendation: build our own core on an agent SDK. Drop the OpenClaw prototype, keep what it taught us.**

The reasoning is one sentence: the expensive part of this job is not the skeleton, it is a single
authorization rule — *an agent returns only what the asking person could open themselves, narrowed
further to the agent's own departments* — and no platform we looked at can express it, so we would
write it ourselves on any route. Once the hard part is ours either way, we pick the route where it
is cheapest to test, smallest to maintain, and least entangled with someone else's model.

## The four routes, same criteria

| | Stay on OpenClaw | Hosted agent platform | **Own core on an agent SDK** | Own core + Drive as the authority |
|---|---|---|---|---|
| Expresses person ∩ agent-scope per material | no (see experiment) | no — our domain objects stay ours | **yes, it's our code** | partly — folder-level, not material-level |
| Chat the director *cannot* read | no — not its model | we'd build it | **yes, by not building the endpoint** | we'd build it |
| draft → in_review → accepted | absent | absent | **ours** | absent |
| Elena manages membership, revoke is instant | config file + `doctor --fix` | ours | **ours, checked per request** | Drive propagation, not instant |
| Two model vendors, EU residency | possible | vendor-shaped | **adapter, one env var** | independent of this |
| Ships in 4 weeks | skeleton yes, rules no | yes | **yes — the core is 5 entities** | no: the test forbids connecting Drive |
| One engineer maintains it | tracks upstream releases | tracks a vendor's beta | **small surface, our tests** | two permission systems to reason about |
| Cost of leaving in a year | rewrite the rules anyway | re-host the loop | **code and data are ours** | Drive becomes load-bearing |

The fourth route deserves a note because it is tempting: the client told us *"folder access there is
already set correctly for every person."* Letting Drive be the source of truth would mean not
building a permission system at all. We reject it for this phase because the test explicitly forbids
connecting Drive, because folder granularity cannot express "this one material", and because
"everything of that department closes for them at that moment" is a promise Drive propagation cannot
make. It stays on the table for file *contents* later, behind our own check.

The hosted-platform route is a real option and the closest runner-up. It removes the agent loop and
sandboxing from our plate. It does not remove the rule — our materials and departments are our
objects, and no platform authorizes them for us. That is why it loses to writing the loop ourselves,
which is roughly a hundred lines.

## Breaking our own choice

The whole recommendation rests on one claim, and if it is wrong we should stay on OpenClaw and keep
three days of free skeleton:

> **OpenClaw cannot express "this agent is limited to the Media department".**

So we installed it and tried. Full protocol and reproduction steps: [`docs/experiment-openclaw.md`](docs/experiment-openclaw.md).

```bash
docker run --rm --entrypoint sh ghcr.io/openclaw/openclaw:latest -c '
node openclaw.mjs setup --baseline >/dev/null 2>&1
node openclaw.mjs config set agents.entries.media-agent.departments "[\"media\"]"
node openclaw.mjs config set users.ines.departments "[\"media\"]"
node openclaw.mjs config set tools.toolsBySender.id:local:ines.allow "[\"read_material\"]"
'
```

```
Config change declined. No settings were saved.
Config validation failed: agents.entries.media-agent: Unrecognized key: "departments"

Config change declined. No settings were saved.
Config validation failed: <root>: Unrecognized key: "users"

Updated tools.toolsBySender.id:local:ines.allow. Change will apply without restarting the gateway.
```

The claim survives. OpenClaw's model is *messaging identity × tool name → permit/deny*; it has no
concept of a department, no concept of an application user, and therefore no way to say which
**rows** a permitted tool may return. The third line shows what it does do, so the comparison is
fair. Credit where due: it rejects unknown keys loudly rather than dropping them silently, which is
why this took three commands instead of a week of debugging.

What this experiment does **not** prove: we did not run a live gateway with a connected channel, so
we have not tested runtime prompt-injection against it. Stated plainly rather than implied.

## What is bad about this choice

- **We own the bugs.** A platform's access control is wrong for us; ours can be wrong *and* ours.
  The mitigation is tests, one per rule in `CLIENT_NOTES.md`, which is why they exist before features.
- **Bus factor of one.** After week 4 a single engineer maintains code only they have held. Tests and
  a short decision log are the only real defence.
- **We build boring things.** Sessions, message storage, retries — all free on a platform, all ours here.

**What would change my mind:** a platform that can express resource-scoped authorization over *our*
objects — where I can write "this agent may read materials where `departmentId ∈ (caller.departments
∩ agent.departments)`" as configuration and have it enforced server-side. If that exists, the
calculus flips immediately and I would rather rent it than own it. Also: if the client's real
appetite turns out to be ten departments and a hundred people rather than three and twelve, the
boring things stop being cheap and a platform wins.

## Four weeks

**End of week 1 — Elena sees a working approval on her phone.** Departments, people, materials,
the draft → in_review → accepted cycle, and the two buttons. No agents yet. This is deliberate: the
approval flow is the thing Victor does every day, and it is testable without a model.

Week 2: agents, the two tools, and the authorization layer with its full test suite, including a
material with an injected `[[call:…]]` in its body. Week 3: Elena's membership administration and
instant revoke, provenance (`createdBy` / `viaAgent`), audit. Week 4: hardening, the real model
behind the adapter, EU hosting, handover docs.

**Refused for now, explicitly:** morning summaries per person, image and video generation, the
cost-per-person page, Google Drive, and any agent ability to approve. The first three are real
wishes and the architecture leaves room for them; none of them is worth a week before the access
rules are provably correct. The last one is refused permanently — see below.

## Cost, for 12 people

Assumptions: ~10 agent turns per person per working day; department context cached between turns;
a mid-tier model for routine work. Rough monthly running cost:

| | per month |
|---|---|
| Model usage (≈2,400 turns, ~90% of input served from cache) | $30–80 |
| Application host + managed Postgres, EU region | €50 |
| Backups, logs, uptime checks | €10 |
| **Total** | **≈ €120–160** |

Not in this table, and larger than it: roughly 0.2 FTE of engineer time. For a 12-person charity the
infrastructure is noise and the people are the cost — which is itself an argument for a small core.

**Cost of leaving this route in a year.** The code and the data are ours and the model sits behind an
adapter, so "leaving" means one of: swapping model vendor (one environment variable, a day of
re-testing), moving hosts (a day), or handing the repository to another team (one to two weeks of
reading, if the tests are good). There is no contract to exit and no proprietary format to export
from. The genuine lock-in is institutional, not technical: one engineer holding the whole model in
their head. That is what the tests and the decision log are for.

## Architecture

```mermaid
flowchart TB
    P["Person<br/><small>X-Person</small>"] --> API["HTTP API :8080"]
    API --> AZ{{"Authorization<br/>caller.departments ∩ agent.departments<br/><small>evaluated per request</small>"}}
    API --> CH[("Chats<br/><small>private per person — no read-others endpoint exists</small>")]
    API --> AG["Agent loop"]
    AG --> TL["Tool layer<br/><small>read_material · create_draft</small>"]
    TL --> AZ
    AZ --> M[("Materials + departments + people<br/><small>Postgres, EU</small>")]
    AG --> MA["Model adapter<br/><small>OpenAI chat-completions</small>"]
    MA --> SB["stub-model<br/><small>default, no key</small>"]
    MA --> V["Vendor A · Vendor B<br/><small>MODEL_BASE_URL</small>"]
```

Three things this diagram is making a point about. The authorization box is reached from **both**
the human path and the tool path, so an agent can never be a way around a rule — it runs with the
asking person's rights, intersected with its own departments, re-evaluated on every call rather than
snapshotted when the chat opened. There is no arrow from any person to another person's chats,
because that endpoint is not built; Elena asked not to be *able* to read them. And `accept` is not in
the tool layer at all — the agent writes drafts, a human signs.

## Part 2 and this recommendation

The first piece runs exactly on the recommended architecture. One clarification, since it is the
likeliest misreading: "our own core" is a statement about where the authorization lives, not an
instruction to import a specific vendor's SDK. The model is reached over plain
`chat-completions` at `MODEL_BASE_URL`, which is what makes `docker compose up` work with no API key
against `stub-model/`, and what satisfies the client's own requirement to keep a choice of two
vendors. Pointing that variable at a live vendor is a one-line change, demonstrable on request.
