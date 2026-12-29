/**
 * The approval cycle: draft → in_review → accepted, with rejection sending a
 * material back to draft carrying a written reason.
 *
 * Every rule here is a line from CLIENT_NOTES.md. The comments name which one,
 * because in a year the comment is what tells the next engineer whether a check
 * is load-bearing or just defensive.
 */
import * as store from './store.ts';
import { canBeApprover, canSeeMaterial, canWriteInDepartment } from './authz.ts';
import { conflict, forbidden, notFound, unprocessable } from './errors.ts';
import type { Material, Person } from './types.ts';

/** Materials this person may see, newest last. Nothing else is ever listed. */
export function list(person: Person): Material[] {
  const departments = store.departments();
  return store.materials().filter((m) => canSeeMaterial(person, m, departments));
}

/**
 * Fetch for a caller, or 404. Used by every mutation below, so a material in a
 * department the caller cannot see is indistinguishable from one that does not
 * exist — including for the agent tool layer.
 */
export function get(person: Person, id: string): Material {
  const material = store.findMaterial(id);
  if (!material) throw notFound('no such material');
  if (!canSeeMaterial(person, material, store.departments())) throw notFound('no such material');
  return material;
}

export function create(
  person: Person,
  input: { departmentId?: unknown; title?: unknown; body?: unknown },
  viaAgent: string | null = null,
): Material {
  const departmentId = typeof input.departmentId === 'string' ? input.departmentId : '';
  const title = typeof input.title === 'string' ? input.title : '';
  const body = typeof input.body === 'string' ? input.body : '';
  if (!departmentId || !title) throw unprocessable('departmentId and title are required');
  if (!store.findDepartment(departmentId)) throw unprocessable('no such department');
  if (!canWriteInDepartment(person, departmentId, store.departments())) {
    throw forbidden('not your department');
  }
  return store.addMaterial({
    id: store.nextId('mat'),
    departmentId,
    title,
    body,
    status: 'draft',
    // "If the agent wrote the draft, show me which agent and who asked."
    createdBy: person.id,
    viaAgent,
    approverId: null,
    reason: null,
  });
}

/**
 * "While it is being checked, nobody changes it. After it is accepted, nobody
 * changes it." Only the author edits a draft — the approver's job is to accept
 * or reject, not to rewrite.
 */
export function patch(person: Person, id: string, input: { title?: unknown; body?: unknown }): Material {
  const material = get(person, id);
  if (material.status !== 'draft') throw conflict(`a ${material.status} material cannot be changed`);
  if (material.createdBy !== person.id) throw forbidden('only the author edits a draft');
  if (typeof input.title === 'string') {
    if (!input.title) throw unprocessable('title cannot be empty');
    material.title = input.title;
  }
  if (typeof input.body === 'string') material.body = input.body;
  return material;
}

/**
 * "The author chooses who checks. Not themselves, of course. And it must be a
 * person who is allowed to see it."
 */
export function submit(person: Person, id: string, input: { approverId?: unknown }): Material {
  const material = get(person, id);
  if (material.status !== 'draft') throw conflict(`a ${material.status} material cannot be submitted`);
  if (material.createdBy !== person.id) throw forbidden('only the author submits');

  const approverId = typeof input.approverId === 'string' ? input.approverId : '';
  if (!approverId) throw unprocessable('approverId is required');
  const approver = store.findPerson(approverId);
  if (!approver) throw unprocessable('no such person');
  if (!canBeApprover(approver, material, store.departments())) {
    throw unprocessable('the approver must be someone else who may see this material');
  }

  material.status = 'in_review';
  material.approverId = approver.id;
  material.reason = null;
  return material;
}

/** Only the chosen approver accepts — not merely anyone senior enough. */
export function accept(person: Person, id: string): Material {
  const material = get(person, id);
  if (material.status !== 'in_review') throw conflict(`a ${material.status} material cannot be accepted`);
  if (material.approverId !== person.id) throw forbidden('only the chosen approver decides');
  material.status = 'accepted';
  return material;
}

/**
 * "If the answer is no, I want a reason in writing, and it goes back to the
 * author as a draft." The approver is cleared, so the author must choose a
 * checker again on resubmission.
 */
export function reject(person: Person, id: string, input: { reason?: unknown }): Material {
  const material = get(person, id);
  if (material.status !== 'in_review') throw conflict(`a ${material.status} material cannot be rejected`);
  if (material.approverId !== person.id) throw forbidden('only the chosen approver decides');

  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (!reason) throw unprocessable('a rejection needs a reason in writing');

  material.status = 'draft';
  material.approverId = null;
  material.reason = reason;
  return material;
}

/** Waiting on this person's decision — the one screen in the phone UI. */
export function awaitingDecisionBy(person: Person): Material[] {
  return list(person).filter((m) => m.status === 'in_review' && m.approverId === person.id);
}
