# Juniper Fund — workspace core

Departments, people, agents, materials and approval, for a twelve-person charity.

The expensive part of this system is one rule: **an agent returns only what the asking person could
open themselves, narrowed further to the agent's own departments.** Everything else is scaffolding
around it. Why we built the core ourselves rather than on a platform — including the experiment that
could have proved that choice wrong — is in [`DECISION.md`](DECISION.md).

## Run it

```bash
docker compose up
```

Port **8080**, from a fresh clone, with no API key. The app talks to `stub-model/` over plain
chat-completions; pointing `MODEL_BASE_URL` at a live vendor is the only change needed to run on a
real model.

```bash
node smoke/smoke.mjs http://localhost:8080   # the provided shape check
node --test tests/rules.test.mjs             # 39 checks, one per rule in CLIENT_NOTES.md
node scripts/demo.mjs                        # optional: fills it with something to look at
```

`POST /test/reset` returns the data to `fixtures/seed.json` exactly, at any time.

## Look at it

Open **http://localhost:8080**. There is no login in this test — identity travels as `X-Person`, and
the person picker in the sidebar stands in for a session. Below 720px it is the 390px phone screen
the brief asks for; above that it becomes a two-column workspace.

Worth clicking, in this order:

1. **As Victor** — materials waiting on him. Open one, accept or reject it. A rejection needs a
   reason in writing.
2. **As Ines** — her inbox is empty (an author is never their own approver), but the list below
   shows everything she may see, including the one Victor sent back, with his reason. Open a draft
   → *Edit* or *Send for approval*. The approver picker offers neither herself nor anyone outside
   Media.
3. **Assistant tab, as Ines** — ask it for the summer campaign (it answers) and then for June
   payroll (it refuses).
4. **Switch to Elena and ask the Media agent for payroll again.** She can see every department —
   the sidebar says so — and she is still refused, because the assistant is Media's. That refusal is
   the whole product.

## Where the interesting code is

| File | What is in it |
|---|---|
| [`src/authz.ts`](src/authz.ts) | **Every access decision.** ~70 lines. Reads no mutable state, so a membership change lands on the next call rather than needing anything invalidated. |
| [`src/agent.ts`](src/agent.ts) | The agent loop and its three tools. Note what is absent: no submit, accept or reject — the capability does not exist rather than sitting behind a check. |
| [`src/materials.ts`](src/materials.ts) | The approval cycle, one comment per rule naming the sentence in `CLIENT_NOTES.md` it enforces. |
| [`tests/rules.test.mjs`](tests/rules.test.mjs) | Test names are quotes from the client. Includes an instruction hidden inside a material body, and access withdrawn while the model is still thinking. |

No dependencies and no build step: Node 24 strips TypeScript types at load, so the image's whole
supply chain is its base image.

## The rest

- [`DECISION.md`](DECISION.md) — the recommendation, four routes compared, the experiment, four-week
  plan, costs.
- [`NOTES.md`](NOTES.md) — assumptions, what is not finished, and three places the agent was
  overruled.
- [`docs/experiment-openclaw.md`](docs/experiment-openclaw.md) — the OpenClaw protocol, reproducible
  in three commands.
