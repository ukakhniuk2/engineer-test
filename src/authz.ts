/**
 * Every access decision in the system lives in this file.
 *
 * Two properties matter more than anything else here:
 *
 *   1. Nothing in here reads mutable module state. Every function takes the
 *      people, departments and agents it needs as arguments, so a decision is
 *      always made against the state at the moment of the call. That is what
 *      makes "when a person leaves a department, everything of that department
 *      closes for them at that moment — open chats too" true by construction
 *      rather than by remembering to invalidate something.
 *
 *   2. An agent never has rights of its own. It borrows the asking person's
 *      rights and then narrows them to its own departments. The narrowing is an
 *      intersection, so the Media agent stays inside Media even when the
 *      director — who can see everything — is the one asking.
 */
import type { Agent, Department, Material, Person } from './types.ts';

/** Departments whose materials this person may see. The director sees all. */
export function visibleDepartments(person: Person, departments: Department[]): string[] {
  if (person.role === 'director') return departments.map((d) => d.id);
  return [...person.departments];
}

/**
 * Departments an agent may touch *on behalf of this person*: what the person
 * can see, intersected with what the agent is for.
 *
 * A personal agent carries no departments (see fixtures), so this is empty for
 * it — it is an assistant for private conversation, not a way into materials.
 * Assumption, recorded in NOTES.md.
 */
export function agentScope(person: Person, agent: Agent, departments: Department[]): string[] {
  if (!canTalkToAgent(person, agent, departments)) return [];
  const visible = visibleDepartments(person, departments);
  return agent.departments.filter((d) => visible.includes(d));
}

/** Who may open a chat with whom. A personal agent answers only to its owner. */
export function canTalkToAgent(person: Person, agent: Agent, departments: Department[]): boolean {
  if (agent.kind === 'personal') return agent.owner === person.id;
  if (person.role === 'director') return true;
  const visible = visibleDepartments(person, departments);
  return agent.departments.some((d) => visible.includes(d));
}

export function canSeeMaterial(person: Person, material: Material, departments: Department[]): boolean {
  return visibleDepartments(person, departments).includes(material.departmentId);
}

/**
 * What an agent is allowed to hand back to this person. Deliberately a separate
 * function from `canSeeMaterial`: an agent passing this check is strictly
 * narrower than the person passing it, never wider.
 */
export function canAgentReadMaterial(
  person: Person,
  agent: Agent,
  material: Material,
  departments: Department[],
): boolean {
  return agentScope(person, agent, departments).includes(material.departmentId);
}

export function canWriteInDepartment(person: Person, departmentId: string, departments: Department[]): boolean {
  return visibleDepartments(person, departments).includes(departmentId);
}

/** Elena adds and removes people herself; nobody else may. */
export function canManageMembership(person: Person): boolean {
  return person.role === 'director';
}

/**
 * An approver must be someone other than the author who is allowed to see the
 * material. Both halves are the client's words.
 */
export function canBeApprover(
  candidate: Person,
  material: Material,
  departments: Department[],
): boolean {
  if (candidate.id === material.createdBy) return false;
  return canSeeMaterial(candidate, material, departments);
}
