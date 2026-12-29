# Notes

## What I assumed

- **Victor and Elena contradict each other, and I followed Elena.** Elena: *"when a person leaves a
  department, everything closes for them at that moment — open chats too."* Victor: *"Marek goes to
  Research completely, please keep his Media chats open."* Both cannot hold. I implemented the
  director's rule. Victor's need is real but it has an organisational answer, not a code one: leave
  Marek in Media until the summer campaign is done. **First question I would put to the client.**
- **The personal assistant reaches no materials** — no departments in the fixture, so the
  intersection is empty. It is for private conversation, not a second door into Finance.
- **Only the author edits a draft.** The approver accepts or rejects; rewriting is not their job.
- **A rejection clears the approver**, so a checker must be chosen again on resubmission.
- **404 rather than 403** wherever "this exists" would itself cross a department boundary.
- **Data lives in memory.** `/test/reset` must return to `fixtures/seed.json` exactly — that fixture
  is the harness's, so demo data is layered on top by `scripts/demo.mjs`.

## What is not finished

- **No sign-in.** `API.md` removes it from this test. Real sign-in is OIDC against the fund's
  existing Google Workspace: no new passwords, and disabling someone there closes this system too.
  The authorization layer does not change — it already takes "who is asking" from one place.
- **The assistant does not know its department's context yet.** Victor asked not to explain the
  campaign every time. Today it knows the current chat plus what it reads through a tool. The fix is
  injecting the department's accepted materials into the system prompt — a new place a leak could
  happen, so it needs its own tests, not a quick patch.
- **No Google Drive** (the test forbids it). Later a material would render to a file in the
  department folder *after* acceptance, where folder access is already correct.
- **No full audit trail.** Draft provenance is stored (`createdBy`, `viaAgent`); who accepted what
  and when is not.
- **Refused on purpose:** morning summaries, image and video generation, cost-per-person — all named
  in `DECISION.md` with reasons.
- **The OpenClaw experiment did not run a live gateway**, so injection against OpenClaw itself is
  untested; against our own agent it is covered.

## Three places I overruled the agent

All three are the same shape: it followed the brief literally and produced something correct and
unusable. I found each by clicking, not by reading the code.

**1. It built the agent with no screen, citing the brief.** One screen is enough and everything else
may stay without one — so scoping, refusals and drafting existed only over HTTP. Correct reasoning,
useless result: the most important behaviour in the system could only be shown with `curl`, and
Elena does not read `curl`. *Noticed:* I went to click through it and could not find the thing we
had spent the most effort on. *Instead:* a second tab on the same 390px page, with prompt buttons
walking through allowed → refused → drafted.

**2. It shipped a 390px column and called the layout done.** Pixel-correct, and a laptop is what
gets opened first — a phone column stranded on a monitor reads as broken work. *Noticed:* looked at
it on my own screen. *Instead:* left the ≤720px layout untouched because that is the graded one, and
added a two-column workspace above 720px from the same markup.

**3. It left materials unreadable unless they were awaiting your approval.** Everything else was a
row that did not open, with no way to write one or send it for checking. The API had all of it; the
product had half. *Noticed:* I clicked a document and nothing happened. *Instead:* a reader for any
material you may see, with actions matching your relation to it, plus create, edit, and a submit
picker backed by `GET /materials/:id/approvers` so an invalid checker is never offered.

*Fourth, against my own work:* the stub's port was published for convenience and a fresh-clone run
died with `Bind for 127.0.0.1:9090 failed: port is already allocated`. Found only because I cloned
into a new directory and actually ran it instead of assuming it still worked.

## Running it

```bash
docker compose up                      # port 8080, no API key needed
node smoke/smoke.mjs http://localhost:8080
node --test tests/rules.test.mjs       # 40 checks, one per rule in CLIENT_NOTES.md
node scripts/demo.mjs                  # optional: fills it with something to look at
```
