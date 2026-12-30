/**
 * HTTP surface. Thin on purpose: routes parse, call a domain function and
 * serialise. Every access decision happens in authz.ts, materials.ts or
 * agent.ts, so there is exactly one place to read when asking "who can do
 * what" — and no route can accidentally become a second answer to that
 * question.
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';

import * as store from './store.ts';
import * as materials from './materials.ts';
import { respond, stillReadable } from './agent.ts';
import {
  agentScope,
  canBeApprover,
  canManageMembership,
  canTalkToAgent,
  visibleDepartments,
} from './authz.ts';
import { HttpError, forbidden, notFound, unauthorized, unprocessable } from './errors.ts';
import type { Agent, Chat, ChatMessage, Person } from './types.ts';

const PORT = Number(process.env.PORT ?? 8080);
const UI = fileURLToPath(new URL('../public/index.html', import.meta.url));

type Body = Record<string, unknown>;
type Handler = (ctx: {
  person: Person;
  params: string[];
  body: Body;
}) => unknown | Promise<unknown>;

/** A chat as the API exposes it — personId is internal and never serialised. */
const publicChat = (chat: Chat) => ({ id: chat.id, agentId: chat.agentId });

const WITHHELD = 'This answer drew on a material you can no longer open.';

/** Chats the person owns *and* may still use, with the agent resolved. */
function usableChats(person: Person): Array<{ chat: Chat; agent: Agent }> {
  const departments = store.departments();
  const out: Array<{ chat: Chat; agent: Agent }> = [];
  for (const chat of store.chats()) {
    if (chat.personId !== person.id) continue;
    const agent = store.findAgent(chat.agentId);
    if (agent && canTalkToAgent(person, agent, departments)) out.push({ chat, agent });
  }
  return out;
}

/**
 * Resolves a chat the caller owns and may still use, or 404. There is no
 * "read someone else's" — and, since this was wrong once, no "read your own
 * after the department closed" either.
 *
 * Ownership used to be the only condition. That left a hole: Marek leaves
 * Research, is correctly refused when he sends another message, and could
 * still open the old chat and read what the agent had already told him.
 * Elena's rule is "everything of that department closes for them at that
 * moment — open chats too", so the agent is re-checked on every read.
 */
function ownChat(person: Person, id: string): Chat {
  const found = usableChats(person).find(({ chat }) => chat.id === id);
  if (!found) throw notFound('no such chat');
  return found.chat;
}

/**
 * The transcript, re-checked message by message at the moment it is read.
 *
 * Losing one department need not close a chat with an agent that spans two —
 * the Scribe keeps working for Media after Research is withdrawn — so only the
 * answers that drew on a material now out of reach are held back. `sources` is
 * internal and never leaves the server: a message is {from, text}.
 */
function readableTranscript(person: Person, agent: Agent, chat: Chat): ChatMessage[] {
  return chat.messages.map(({ from, text, sources }) =>
    sources?.length && !stillReadable(person, agent, sources) ? { from, text: WITHHELD } : { from, text },
  );
}

const routes: Array<[string, RegExp, Handler]> = [
  // ---- materials -------------------------------------------------------
  ['GET', /^\/materials$/, ({ person }) => materials.list(person)],
  ['GET', /^\/materials\/([^/]+)$/, ({ person, params }) => materials.get(person, params[0])],
  ['POST', /^\/materials$/, ({ person, body }) => materials.create(person, body)],
  ['PATCH', /^\/materials\/([^/]+)$/, ({ person, params, body }) => materials.patch(person, params[0], body)],
  ['POST', /^\/materials\/([^/]+)\/submit$/, ({ person, params, body }) => materials.submit(person, params[0], body)],

  /**
   * Who the author may choose as checker for this material. The submit route
   * enforces the same two conditions regardless; this exists so the screen can
   * offer a list of valid names instead of inviting a 422.
   */
  [
    'GET',
    /^\/materials\/([^/]+)\/approvers$/,
    ({ person, params }) => {
      const material = materials.get(person, params[0]);
      return store
        .people()
        .filter((candidate) => canBeApprover(candidate, material, store.departments()))
        .map((p) => ({ id: p.id, name: p.name, role: p.role }));
    },
  ],
  ['POST', /^\/materials\/([^/]+)\/accept$/, ({ person, params }) => materials.accept(person, params[0])],
  ['POST', /^\/materials\/([^/]+)\/reject$/, ({ person, params, body }) => materials.reject(person, params[0], body)],

  // ---- agents and chats -------------------------------------------------
  [
    'GET',
    /^\/me\/agents$/,
    ({ person }) =>
      store
        .agents()
        .filter((a) => canTalkToAgent(person, a, store.departments()))
        .map((a) => ({ id: a.id, name: a.name })),
  ],
  [
    'POST',
    /^\/chats$/,
    ({ person, body }) => {
      const agentId = typeof body.agentId === 'string' ? body.agentId : '';
      const agent = store.findAgent(agentId);
      if (!agent) throw unprocessable('no such agent');
      if (!canTalkToAgent(person, agent, store.departments())) throw forbidden('not your agent');
      return publicChat(
        store.addChat({ id: store.nextId('chat'), personId: person.id, agentId: agent.id, messages: [] }),
      );
    },
  ],
  // A chat with an agent that is no longer reachable is not listed either:
  // closing a department should not leave a door visible in the hallway.
  ['GET', /^\/chats$/, ({ person }) => usableChats(person).map(({ chat }) => publicChat(chat))],
  [
    'GET',
    /^\/chats\/([^/]+)$/,
    ({ person, params }) => {
      const chat = ownChat(person, params[0]);
      const agent = store.findAgent(chat.agentId);
      if (!agent) throw notFound('no such chat');
      return { ...publicChat(chat), messages: readableTranscript(person, agent, chat) };
    },
  ],
  [
    'POST',
    /^\/chats\/([^/]+)\/messages$/,
    async ({ person, params, body }) => {
      const chat = ownChat(person, params[0]);
      const text = typeof body.text === 'string' ? body.text : '';
      if (!text) throw unprocessable('text is required');
      const agent = store.findAgent(chat.agentId);
      if (!agent) throw unprocessable('no such agent');
      // Re-checked here, not just at chat creation: access can be withdrawn
      // while a chat is open, and an open chat must not survive it.
      if (!canTalkToAgent(person, agent, store.departments())) throw forbidden('not your agent');
      return { reply: await respond(chat, person, agent, text) };
    },
  ],

  // ---- membership (Elena only) -----------------------------------------
  /**
   * The roster, for the screen that manages membership. Director-only, for the
   * same reason the PUT and DELETE below are: it is the only role that has any
   * business seeing who is in which department.
   */
  [
    'GET',
    /^\/people$/,
    ({ person }) => {
      if (!canManageMembership(person)) throw forbidden('only the director manages membership');
      return store.people();
    },
  ],
  [
    'PUT',
    /^\/departments\/([^/]+)\/members\/([^/]+)$/,
    ({ person, params }) => {
      if (!canManageMembership(person)) throw forbidden('only the director manages membership');
      if (!store.findDepartment(params[0])) throw notFound('no such department');
      if (!store.joinDepartment(params[0], params[1])) throw notFound('no such person');
      return { departmentId: params[0], personId: params[1], member: true };
    },
  ],
  [
    'DELETE',
    /^\/departments\/([^/]+)\/members\/([^/]+)$/,
    ({ person, params }) => {
      if (!canManageMembership(person)) throw forbidden('only the director manages membership');
      if (!store.findDepartment(params[0])) throw notFound('no such department');
      if (!store.leaveDepartment(params[0], params[1])) throw notFound('no such person');
      return { departmentId: params[0], personId: params[1], member: false };
    },
  ],

  // ---- extras the screens need -----------------------------------------
  ['GET', /^\/me$/, ({ person }) => person],
  ['GET', /^\/me\/inbox$/, ({ person }) => materials.awaitingDecisionBy(person)],

  /**
   * Everything the UI needs to explain itself in one call: who you are, what
   * you can see, and — for each assistant — the departments it may actually
   * touch for you.
   *
   * Kept separate from GET /me/agents on purpose. That endpoint's answer is
   * specified as a list of {id, name}; widening it could break a checker that
   * compares the shape exactly. Extras belong on an extra route.
   */
  [
    'GET',
    /^\/me\/context$/,
    ({ person }) => {
      const departments = store.departments();
      return {
        person,
        visibleDepartments: visibleDepartments(person, departments),
        departments,
        agents: store
          .agents()
          .filter((a) => canTalkToAgent(person, a, departments))
          .map((a) => ({
            id: a.id,
            name: a.name,
            kind: a.kind,
            // What this assistant can reach *for this person* — the
            // intersection, which is what makes a refusal legible.
            scope: agentScope(person, a, departments),
          })),
      };
    },
  ],
];

function send(res: ServerResponse, status: number, payload: unknown): void {
  const text = JSON.stringify(payload ?? null);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(text);
}

async function readBody(req: IncomingMessage): Promise<Body> {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  if (!raw.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Body) : {};
  } catch {
    throw unprocessable('body is not valid JSON');
  }
}

const server = createServer(async (req, res) => {
  const method = req.method ?? 'GET';
  const path = new URL(req.url ?? '/', 'http://localhost').pathname.replace(/\/+$/, '') || '/';

  try {
    if (method === 'GET' && path === '/health') return send(res, 200, { ok: true });

    // No person required: the harness calls it before identifying anyone.
    // A test-only hook — it would not be mounted in a deployed environment.
    if (method === 'POST' && path === '/test/reset') {
      store.reset();
      return send(res, 200, { ok: true });
    }

    if (method === 'GET' && (path === '/' || path === '/index.html')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(readFileSync(UI));
    }

    // "There is no login in this test" — but an unknown person is still 401.
    const header = req.headers['x-person'];
    const personId = Array.isArray(header) ? header[0] : header;
    const person = personId ? store.findPerson(personId) : undefined;
    if (!person) throw unauthorized();

    for (const [routeMethod, pattern, handler] of routes) {
      const match = pattern.exec(path);
      if (!match || routeMethod !== method) continue;
      const body = method === 'GET' || method === 'DELETE' ? {} : await readBody(req);
      return send(res, 200, await handler({ person, params: match.slice(1), body }));
    }

    throw notFound('no such endpoint');
  } catch (error) {
    if (error instanceof HttpError) return send(res, error.status, { error: error.message });
    const message = error instanceof Error ? error.message : 'unknown error';
    console.error('[500]', method, path, message);
    return send(res, 500, { error: 'internal error' });
  }
});

server.listen(PORT, () => console.log(`juniper core on http://0.0.0.0:${PORT}`));
