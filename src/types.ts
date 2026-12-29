export type Role = 'director' | 'head' | 'member';
export type Status = 'draft' | 'in_review' | 'accepted';
export type AgentKind = 'work' | 'personal';

export interface Person {
  id: string;
  name: string;
  role: Role;
  departments: string[];
}

export interface Department {
  id: string;
  name: string;
}

export interface Agent {
  id: string;
  name: string;
  kind: AgentKind;
  departments: string[];
  owner?: string;
}

export interface Material {
  id: string;
  departmentId: string;
  title: string;
  body: string;
  status: Status;
  createdBy: string;
  viaAgent: string | null;
  approverId: string | null;
  reason: string | null;
}

export interface ChatMessage {
  from: string;
  text: string;
}

/**
 * A chat belongs to exactly one person. `personId` is never exposed over the
 * API and there is no endpoint that lists or reads another person's chats —
 * see DECISION.md on Elena's "I do not want to be able to".
 */
export interface Chat {
  id: string;
  personId: string;
  agentId: string;
  messages: ChatMessage[];
}
