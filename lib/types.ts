export type Status = "collecting" | "reviewing" | "locked";
export type TaskStatus = "todo" | "submitted" | "done";
export type ProofType = "text" | "link";
/** Chosen by the teammate who checks the work, never by AI. 1 basic, 2 clear, 3 strong. */
export type Quality = 1 | 2 | 3;

export type Member = {
  id: string;
  name: string;
  is_leader: boolean;
  token_hash: string;
  profile_text: string;
  accepted_at: string | null;
};

export type Task = {
  id: string;
  /** Set on a subtask. Subtasks can't have subtasks of their own. */
  parent_id: string | null;
  title: string;
  description: string;
  skill: string;
  estimated_hours: number;
  start_date: string;
  due_date: string;
  owner_id: string | null;
  /** Others who share this task. Everyone on it gets an equal part of its hours, and none of them can confirm it. */
  partner_ids: string[];
  /** Someone was asked to take this over, or to share it. Nothing changes until they say yes. */
  offer: { to: string; by: string; kind: "move" | "join"; due_date: string | null } | null;
  /** Added after the plan was locked, and its owner hasn't agreed to it yet. */
  pending: boolean;
  reason: string;
  status: TaskStatus;
  proof_type: ProofType | null;
  proof_value: string | null;
  /** What the owner did, when the proof itself is a link. */
  proof_note: string | null;
  /** Words in the linked Google Doc when proof was added. Null when it isn't a doc we can open. */
  proof_words: number | null;
  submitted_at: string | null;
  /** What AI said about this proof. Cleared when new proof arrives. */
  ai_check: { at: string; verdict: "pass" | "unsure"; summary: string } | null;
  /** Used for thin proof only, where each checker has to say what they looked at. */
  checks: { by: string; at: string; note: string }[];
  confirmed_by: string | null;
  confirmed_at: string | null;
  quality: Quality | null;
  /** Why a teammate sent it back. Cleared when new proof arrives. */
  review_note: string | null;
};

export type EventType =
  | "created" | "joined" | "removed" | "listed" | "divided" | "edited" | "accepted" | "locked"
  | "added" | "agreed" | "declined" | "proof" | "returned" | "confirmed" | "checked" | "split" | "deleted"
  | "offered" | "refused" | "moved" | "shared";

/** One line of the project's history. Names are copied in, so they survive a member being removed. */
export type HistoryEvent = {
  at: string;
  type: EventType;
  by: string;
  by_name: string;
  task_id?: string;
  title?: string;
  /** Whose task it is, so the history tree can draw it on their branch. */
  owner_id?: string | null;
  count?: number;
  quality?: Quality;
  /** Proof came in after the due date. */
  late?: boolean;
  /** The other person in a handover. */
  other?: string;
  kind?: "move" | "join";
};

export type Project = {
  id: string;
  name: string;
  brief_text: string;
  deadline: string;
  created_at: string;
  locked_at: string | null;
  join_secret: string;
  view_secret: string;
  /** Goes up on every plan edit, so nobody can accept a plan they have not seen. */
  plan_version: number;
  ai_calls: number;
  profile_calls: number;
  review_calls: number;
  is_sample: boolean;
  members: Member[];
  tasks: Task[];
  events: HistoryEvent[];
};

/** What a signed-in member receives. Never includes anyone else's strengths answers. */
export type MemberView = {
  id: string;
  name: string;
  brief_text: string;
  deadline: string;
  created_at: string;
  locked_at: string | null;
  status: Status;
  plan_version: number;
  is_sample: boolean;
  join_token: string;
  view_token: string;
  me: { id: string; name: string; is_leader: boolean; profile_text: string };
  members: { id: string; name: string; is_leader: boolean; answered: boolean; accepted: boolean }[];
  tasks: Task[];
  events: HistoryEvent[];
};

export type ProfessorTask = Omit<Task, "reason" | "skill" | "review_note" | "offer">;

/** What the professor receives: no strengths answers, and no reasons, which can hint at them. */
export type ProfessorView = {
  name: string;
  deadline: string;
  created_at: string;
  locked_at: string | null;
  status: Status;
  is_sample: boolean;
  members: { id: string; name: string }[];
  tasks: ProfessorTask[];
  events: HistoryEvent[];
};
