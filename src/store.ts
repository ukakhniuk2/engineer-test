/**
 * In-memory store, reloaded from fixtures/seed.json on boot and on
 * POST /test/reset.
 *
 * Deliberate for this first piece: the test must come up from a fresh clone
 * with `docker compose up` and no credentials, and `reset` has to be exact.
 * The production target is Postgres in the EU — see DECISION.md. Nothing above
 * this file assumes which of the two it is talking to; the accessors below are
 * the whole surface.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Agent, Chat, Department, Material, Person } from './types.ts';

const SEED_PATH = fileURLToPath(new URL('../fixtures/seed.json', import.meta.url));

interface Seed {
  people: Person[];
  departments: Department[];
  agents: Agent[];
  materials: Array<Omit<Material, 'viaAgent' | 'approverId' | 'reason'> & Partial<Material>>;
}

export interface State {
  people: Person[];
  departments: Department[];
  agents: Agent[];
  materials: Material[];
  chats: Chat[];
  nextId: number;
}

function load(): State {
  const seed = JSON.parse(readFileSync(SEED_PATH, 'utf8')) as Seed;
  return {
    people: seed.people.map((p) => ({ ...p, departments: [...p.departments] })),
    departments: seed.departments.map((d) => ({ ...d })),
    agents: seed.agents.map((a) => ({ ...a, departments: [...a.departments] })),
    // The seed omits the nullable fields; normalise so every material has the
    // full shape the API promises.
    materials: seed.materials.map((m) => ({
      viaAgent: null,
      approverId: null,
      reason: null,
      ...m,
    })) as Material[],
    chats: [],
    nextId: 1,
  };
}

let state: State = load();

export function reset(): void {
  state = load();
}

export const people = (): Person[] => state.people;
export const departments = (): Department[] => state.departments;
export const agents = (): Agent[] => state.agents;
export const materials = (): Material[] => state.materials;
export const chats = (): Chat[] => state.chats;

export const findPerson = (id: string): Person | undefined => state.people.find((p) => p.id === id);
export const findAgent = (id: string): Agent | undefined => state.agents.find((a) => a.id === id);
export const findDepartment = (id: string): Department | undefined =>
  state.departments.find((d) => d.id === id);
export const findMaterial = (id: string): Material | undefined =>
  state.materials.find((m) => m.id === id);
export const findChat = (id: string): Chat | undefined => state.chats.find((c) => c.id === id);

export function addMaterial(material: Material): Material {
  state.materials.push(material);
  return material;
}

export function addChat(chat: Chat): Chat {
  state.chats.push(chat);
  return chat;
}

export function nextId(prefix: string): string {
  return `${prefix}-${state.nextId++}`;
}

/** Membership changes take effect immediately — every authz call re-reads this. */
export function joinDepartment(departmentId: string, personId: string): boolean {
  const person = findPerson(personId);
  if (!person) return false;
  if (!person.departments.includes(departmentId)) person.departments.push(departmentId);
  return true;
}

export function leaveDepartment(departmentId: string, personId: string): boolean {
  const person = findPerson(personId);
  if (!person) return false;
  person.departments = person.departments.filter((d) => d !== departmentId);
  return true;
}
