/**
 * Fills a running instance with enough material to actually look at.
 *
 *   node scripts/demo.mjs [http://localhost:8080]
 *
 * Deliberately NOT part of fixtures/seed.json. That file is the harness's, and
 * POST /test/reset must return to it exactly — a checker that counts what Ines
 * can see would break if we padded the fixture. This script layers demo data
 * on top through the public API, which also means every item below had to pass
 * the same authorization the UI does.
 */
const BASE = (process.argv[2] ?? 'http://localhost:8080').replace(/\/$/, '');

async function call(person, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(person ? { 'x-person': person } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  if (!res.ok) throw new Error(`${method} ${path} as ${person} → ${res.status} ${text.slice(0, 120)}`);
  return json;
}

/** Author writes a material; optionally sends it to an approver. */
async function write(author, departmentId, title, body, approverId) {
  const material = await call(author, 'POST', '/materials', { departmentId, title, body });
  if (approverId) await call(author, 'POST', `/materials/${material.id}/submit`, { approverId });
  return material;
}

/** Same, but the department's assistant writes the draft on the person's behalf. */
async function writeViaAgent(person, agentId, departmentId, title, body, approverId) {
  const chat = await call(person, 'POST', '/chats', { agentId });
  const instruction = `[[call:create_draft ${JSON.stringify({ departmentId, title, body })}]]`;
  await call(person, 'POST', `/chats/${chat.id}/messages`, { text: instruction });
  const mine = await call(person, 'GET', '/materials');
  const made = mine.filter((m) => m.viaAgent === agentId && m.title === title).pop();
  if (made && approverId) await call(person, 'POST', `/materials/${made.id}/submit`, { approverId });
  return made;
}

await call(null, 'POST', '/test/reset');

// ---- Media -----------------------------------------------------------------
await write('ines', 'media', 'Autumn campaign brief',
  'Launch week is 3 October. We lead with the evening-classes story and keep the budget line out of the public post.',
  'victor');

await write('ines', 'media', 'Open day — press note',
  'Short note for local press about the November open day. One quote from a parent, no figures.',
  'victor');

await writeViaAgent('ines', 'media-agent', 'media', 'Partner thank-you note',
  'Thanks to the autumn partners for funding the evening classes. Warm, two paragraphs, no numbers.',
  'victor');

await write('marek', 'media', 'Summer campaign — closing report',
  'What worked: the room-sharing photos. What did not: the Tuesday mailout. Recommend repeating in spring.',
  'victor');

// Rejected once, so the "sent back" state is visible with a real reason.
const sentBack = await write('ines', 'media', 'Donor newsletter — December',
  'Draft newsletter for December donors.', 'victor');
await call('victor', 'POST', `/materials/${sentBack.id}/reject`, {
  reason: 'The budget line is still in the body — take it out before this goes near donors.',
});

// Already accepted, so a finished item is visible too.
const done = await write('marek', 'media', 'Photo consent wording',
  'Standard consent sentence for photographs taken at fund events.', 'victor');
await call('victor', 'POST', `/materials/${done.id}/accept`);

// ---- Research --------------------------------------------------------------
await write('tomas', 'research', 'Parents survey — findings',
  'Finding 7 holds: evening classes are the most wanted. Sample is 94 parents across three districts.',
  'sofia');

await writeViaAgent('tomas', 'research-agent', 'research', 'Survey method note',
  'How the parents survey was run: districts, sample size, and the two questions we would change next time.',
  'sofia');

await write('sofia', 'research', 'Reading list for the evening classes',
  'Six titles, two per age band. Costs to follow once we have the supplier quote.', 'tomas');

// ---- Finance ---------------------------------------------------------------
// Nadia is alone in Finance, so she has nobody to send this to — which is
// itself worth seeing on screen.
await write('nadia', 'finance', 'Q4 grant reconciliation',
  'Reconciles the autumn grant against spend. Two line items still unmatched, both under 200 EUR.');

const inbox = await call('victor', 'GET', '/me/inbox');
const all = await call('elena', 'GET', '/materials');
console.log(`Demo data loaded into ${BASE}`);
console.log(`  ${all.length} materials across three departments`);
console.log(`  ${inbox.length} waiting on Victor, and one sent back to Ines with a reason`);
console.log('\nOpen http://localhost:8080 — start as Victor, then switch to Ines, then Elena.');
console.log('POST /test/reset returns to the plain fixture at any time.');
