export type Status = "collecting" | "reviewing" | "locked";
export type TaskStatus = "todo" | "submitted" | "done";
export type ProofType = "text" | "link";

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
  title: string;
  description: string;
  skill: string;
  estimated_hours: number;
  due_date: string;
  owner_id: string | null;
  reason: string;
  status: TaskStatus;
  proof_type: ProofType | null;
  proof_value: string | null;
  submitted_at: string | null;
  confirmed_by: string | null;
  confirmed_at: string | null;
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
  is_sample: boolean;
  members: Member[];
  tasks: Task[];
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
};

export type ProfessorTask = Omit<Task, "reason" | "skill">;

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
};
