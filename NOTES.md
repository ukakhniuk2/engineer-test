# Notes

## What I assumed

- **Victor and Elena contradict each other, and I followed Elena.** Elena: *"when a person
  leaves a department, everything of that department closes for them at that moment — open chats
  too."* Victor: *"Marek goes to Research completely from Monday, please keep his Media chats
  open."* Both cannot hold. I implemented Elena's rule, because it is the director's and it is a
  security rule. Victor's need is real but it is an organisational answer, not a code one: leave
  Marek in Media until the summer campaign is finished. **This is the question I would put to the
  client first.**
- **The personal assistant reaches no materials.** It carries no departments in the fixture, so the
  intersection is empty. It is for private conversation, not a second door into Finance.
- **Only the author edits a draft.** Not the approver, not the director. The approver's job is to
  accept or reject, not to rewrite.
- **A rejection clears the approver**, so the author must choose a checker again on resubmission.
- **404 rather than 403** wherever saying "this exists" would itself cross a department boundary.
- **The data lives in memory.** `POST /test/reset` must return to `fixtures/seed.json` exactly, and
  that fixture is the harness's — demo data is layered on top by `scripts/demo.mjs` instead.

## What is not finished

- **No sign-in.** `API.md` removes it from this test; identity arrives as `X-Person`. Real sign-in
  would be OIDC against the fund's existing Google Workspace — they are all in it already, so no new
  passwords, and disabling someone there closes this system too. The authorization layer does not
  change: it already takes "who is asking" from one place.
- **The assistant does not yet know its department's context.** Victor asked not to explain the
  campaign every time. Today an agent knows only the current chat plus what it reads through a tool.
  The fix is injecting the department's accepted materials into the system prompt — which is a new
  place a leak could happen, so it needs its own tests rather than a quick patch.
- **No Google Drive.** The test forbids connecting it. Later a material would render to a file in
  the department folder *after* it is accepted, where folder access is already correct.
- **No full audit trail.** Provenance of a draft is stored (`createdBy`, `viaAgent`); who accepted
  what and when is not.
- **Refused on purpose:** morning summaries, image and video generation, the cost-per-person page.
  All named in `DECISION.md` with reasons.
- **The OpenClaw experiment did not run a live gateway**, so prompt-injection against OpenClaw
  itself is untested — only against our own agent, where it is covered.

## Three places I overruled the agent

**1. It built the agent with no screen, and cited the brief for it.**
The brief says one screen is enough and everything else may stay without one, so the whole agent
layer — scoping, refusals, drafting — existed only over HTTP. The agent's reasoning was correct and
the result was useless: the single most important behaviour in the system could only be shown with
`curl`, and Elena does not read `curl`. **How I noticed:** I opened it to click through and could
not find the thing we had spent the most effort on. **What I did instead:** a second tab on the same
390px page, with three prompt buttons that walk through allowed → refused → drafted.

**2. It shipped a 390px column and called the layout done.**
Pixel-correct against the brief, and a laptop is what gets opened first — a phone column stranded in
the middle of a monitor reads as broken work. **How I noticed:** looked at it on my own screen.
**What I did instead:** kept the ≤720px layout untouched because that is the graded one, and added a
two-column workspace above 720px from the same markup.

**3. It left materials unreadable unless they happened to be awaiting your approval.**
Everything else was a row in a list that did not open, with no way to write a material or send one
for checking. The API had all of it; the product had half. **How I noticed:** I clicked a document
and nothing happened. **What I did instead:** a reader that opens any material you may see, with the
actions that match your relation to it, plus create, edit and a submit picker backed by
`GET /materials/:id/approvers` so the author cannot be offered an invalid checker.

*A fourth, caught against my own work:* the stub model's port was published to the host for
convenience, and a fresh-clone run died with `Bind for 127.0.0.1:9090 failed: port is already
allocated`. Convenience for me is not worth a start-up failure on the grader's machine. Found only
because I cloned into a new directory and ran it, rather than trusting that it still worked.

## Running it

```bash
docker compose up                      # port 8080, no API key needed
node smoke/smoke.mjs http://localhost:8080
node --test tests/rules.test.mjs       # 39 checks, one per rule in CLIENT_NOTES.md
node scripts/demo.mjs                  # optional: fills it with something to look at
```
