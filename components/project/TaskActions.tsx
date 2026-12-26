"use client";
import { type ReactNode, useState } from "react";
import { ErrorNote, Icon, Pop, QUALITY, Tag, TaskMark, usePhone, useRun } from "@/components/kit";
import { SharedBy } from "@/components/views/TaskDetails";
import { clock, dayOf, hoursText, shortDate, stamp } from "@/lib/client";
import { AI_ID, canReplace, checksNeeded, flagsOf, isOn, isOverdue, isTardy, offerHours, team, thinness, today, versionOf } from "@/lib/rules";
import type { ProfessorTask, Task } from "@/lib/types";
import { AICheck } from "./AICheck";
import { ConfirmForm, RATE, thinLine } from "./ConfirmForm";
import type { Ctx } from "./ctx";
import { FixForm } from "./FixForm";
import { HoursSplit, OfferForm } from "./OfferForm";
import { ProofForm } from "./ProofForm";
import { ReplyForm } from "./ReplyForm";
import css from "./work.module.css";

/** What someone just did, so the page can say what happens next. */
export type Done = { kind: "proof" | "confirmed" | "returned" | "agreed" | "declined" | "asked" | "accepted" | "refused"; id: string; to?: string };
type Look = Pick<Ctx, "colorOf" | "nameOf">;

export const at = (iso: string) => `${shortDate(dayOf(iso))} at ${clock(iso)}`;
export const dueText = (t: Pick<Task, "due_date">) => (t.due_date === today() ? "due today" : `due ${shortDate(t.due_date)}`);

/** How a task stands, in one line. Red means it needs work from its owner. */
export function standing(t: Task): { text: string; red: boolean } {
  const late = t.status !== "todo" && isTardy(t) ? ", handed in late" : "";
  if (t.pending) return { text: "Not agreed yet", red: false };
  if (t.status === "done") return { text: `Confirmed${t.quality ? ` with ${QUALITY[t.quality]} proof` : t.confirmed_by === AI_ID ? " by AI" : ""}${late}`, red: false };
  if (t.status === "submitted") return { text: `Waiting for a check${late}`, red: false };
  const over = isOverdue(t) ? `Overdue since ${shortDate(t.due_date)}` : "";
  if (t.review_note) return { text: `Sent back for fixes${over && `. ${over}`}`, red: true };
  return over ? { text: over, red: true } : { text: "Not done yet", red: false };
}

export const WhoWhen = ({ task: t, colorOf, nameOf }: Look & { task: Task }) => (
  <div className={css.who}>
    {team(t).map((id) => <Tag key={id} person={colorOf(id)}>{nameOf(id)}</Tag>)}
    <span className="small muted">{hoursText(t.estimated_hours)}{!isOverdue(t) && `, ${dueText(t)}`}</span>
  </div>
);

/** A task's title as a button that opens it. */
export const OpenTask = ({ task: t, onPick }: { task: Task; onPick: (id: string, from: Element) => void }) => (
  <button type="button" className={css.name} onClick={(e) => onPick(t.id, e.currentTarget)}><span>{t.title}</span><Icon name="chevron" size={14} /></button>
);

/** Mark, title, people, hours and state. With `onPick` the title opens the task. */
export function TaskHead({ task: t, colorOf, nameOf, onPick }: Look & { task: Task; onPick?: (id: string, from: Element) => void }) {
  const s = standing(t);
  return (
    <div className={css.head}>
      <TaskMark task={t} person={colorOf(t.owner_id)} />
      <div className={css.about}>
        <h3>{onPick ? <OpenTask task={t} onPick={onPick} /> : t.title}</h3>
        <WhoWhen task={t} colorOf={colorOf} nameOf={nameOf} />
        <SharedBy task={t} nameOf={nameOf} />
        <p className={`${css.state}${s.red ? " red" : ""}`}>{s.text}</p>
      </div>
    </div>
  );
}

/** The work itself: a link, a photo you can see, a file you can open, or a written note. */
export function WorkLink({ task: t, small = false }: { task: ProfessorTask; small?: boolean }) {
  if (!t.proof_value) return null;
  const size = small ? " small" : "";
  if (t.proof_type === "text") return <p className={`${css.words}${size}`}>“{t.proof_value}”</p>;
  const file = t.proof_type === "file" ? t.proof_file : null;
  const url = file ? `/api/files/${t.proof_value}` : t.proof_value;
  return (
    <a className={`${css.open}${size}`} href={url} target="_blank" rel="noopener noreferrer nofollow">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {file?.type.startsWith("image/") && !small ? <img src={url} alt="" loading="lazy" /> : <Icon name={file ? "file" : "link"} size={small ? 16 : 18} />}
      <span>{file ? file.name : url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</span>
    </a>
  );
}

const AI_SAYS = { ok: "Checked by AI. It covers the task.", unsure: "AI couldn't tell, so a teammate decides.", failed: "AI didn't check this one.", flag: "", unread: "" };

/** Proof on a card. The full record, with earlier owners, opens with the task. */
export function CardProof({ task: t, nameOf }: { task: Task; nameOf: Ctx["nameOf"] }) {
  const flags = flagsOf(t).filter((f) => f.kind !== "overdue");
  const ai = t.ai_check;
  if (!t.proof_value && !flags.length && !t.reply) return null;
  return (
    <div className={css.proof}>
      <WorkLink task={t} />
      {t.proof_note && <p className={`${css.words} small muted`}>{t.proof_note}</p>}
      {flags.map((f) => {
        const [head, ...rest] = f.text.split(": ");
        return <p key={f.kind} className="small"><b>{head}</b>{rest.length > 0 && <span className="muted"> {rest.join(": ")}</span>}</p>;
      })}
      {ai && (AI_SAYS[ai.result] || ai.note) && <p className="small muted">{AI_SAYS[ai.result] || `AI noticed: ${ai.note}`}</p>}
      {t.reply && <p className="small"><b>{nameOf(t.reply.by ?? t.owner_id)}</b> <span className="muted">replied, {stamp(t.reply.at)}</span><br />{t.reply.text}</p>}
      {t.checks.map((c) => <p key={c.by} className="small"><b>{nameOf(c.by)}</b> <span className="muted">checked it on {at(c.at)}</span><br />{c.note}</p>)}
    </div>
  );
}

/** Someone was asked and hasn't answered. Whoever asked can take it back. */
export function Asked({ task: t, act, nameOf, canCancel }: Pick<Ctx, "act" | "nameOf"> & { task: Task; canCancel: boolean }) {
  const { run, busy, error } = useRun();
  if (!t.offer) return null;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className={css.end}>
        <span className="small muted">{nameOf(t.offer.to)} was asked to {t.offer.kind === "join" ? "share this" : "take this over"}.</span>
        {canCancel && <button type="button" className="btn quiet small" disabled={busy} onClick={() => run(() => act({ action: "cancel_offer", task_id: t.id }))}>Cancel request</button>}
      </div>
      <ErrorNote message={error} />
    </div>
  );
}

type Form = "proof" | "confirm" | "fix" | "offer" | "reply";
type Deed = { name: Form; label: string; title: string; aria?: string; main?: boolean; proof?: boolean; body: ReactNode };

/**
 * Everything this person can do with a task right now, after the plan is locked.
 * On a card the forms open next to their button. Inside an open task (`panel`) they take the buttons' place.
 * `brief` leaves only the main button, for a short row in a list.
 */
export function TaskActions({ panel = false, brief = false, primary = panel, onDone, ...ctx }: Ctx & { task: Task; panel?: boolean; brief?: boolean; primary?: boolean; onDone?: (d: Done) => void }) {
  const { p, act, nameOf, colorOf, task: t } = ctx;
  const [form, setForm] = useState<Form | null>(null);
  const { run, busy, error } = useRun();
  const phone = usePhone();
  const mine = isOn(t, p.me.id);
  const canAsk = mine || (panel && p.me.is_leader);
  const close = () => setForm(null);
  const did = (kind: Done["kind"], to?: string) => onDone?.({ kind, id: t.id, to });
  const go = (action: string, kind: Done["kind"], more: Record<string, unknown> = {}) => run(async () => { await act({ action, task_id: t.id, ...more }); did(kind); });
  const strong = `btn${primary && !form ? " primary" : ""}`;
  const second = phone ? "btn" : "btn quiet";

  if (t.pending) {
    if (t.owner_id !== p.me.id) return <p className="small muted">{t.owner_id ? `Waiting for ${nameOf(t.owner_id)} to agree.` : "Nobody has taken this yet. The leader can choose someone."}</p>;
    const past = t.due_date < today();
    return (
      <div className="stack">
        {past && <p className="small">The due date has passed. Ask the leader for a new one before you agree.</p>}
        <ErrorNote message={error} />
        <div className={css.end}>
          <button type="button" className={strong} disabled={busy || past} onClick={() => go("agree_task", "agreed", { seen: versionOf(t) })}>Agree</button>
          <button type="button" className={second} disabled={busy} onClick={() => go("decline_task", "declined")}>Decline</button>
        </div>
      </div>
    );
  }

  const thin = !!thinness(t);
  const needed = checksNeeded(p.members.length, t);
  const checked = t.checks.some((c) => c.by === p.me.id);
  const canCheck = t.status === "submitted" && !mine && !checked;
  const open = t.status === "todo";
  const deeds: Deed[] = [];
  const back = <FixForm act={act} task={t} owner={nameOf(t.owner_id)} close={close} onSent={() => did("returned")} />;
  if (canCheck) {
    deeds.push({ name: "confirm", label: "Confirm", title: thin ? "Check thin proof" : RATE, main: true, proof: true, body: <ConfirmForm act={act} task={t} needed={needed} ask={phone && !panel} close={close} onSent={() => did("confirmed")} /> });
    deeds.push({ name: "fix", label: "Return for fixes", title: "Return for fixes", proof: true, body: back });
  } else if (t.status === "submitted" && !mine) deeds.push({ name: "fix", label: "Return for fixes", title: "Return for fixes", proof: true, body: back });
  else if (t.confirmed_by === AI_ID && !mine) deeds.push({ name: "fix", label: "Not right? Send it back", title: "Return for fixes", proof: true, body: back });
  if (mine && (open || canReplace(t))) {
    const verb = open ? "Add" : "Replace";
    deeds.push({ name: "proof", label: `${verb} proof`, title: `${verb} proof`, aria: `${verb} proof for ${t.title}`, main: open, body: <ProofForm act={act} task={t} close={close} onSent={() => did("proof")} /> });
  }
  if (panel && !t.offer && (open ? canAsk : p.me.is_leader)) {
    const label = open ? "Hand over or share" : "Move to someone else";
    deeds.push({ name: "offer", label, title: label, aria: `${label}: ${t.title}`, body: <OfferForm {...ctx} close={close} onSent={(to) => did("asked", to)} /> });
  }
  if (mine && flagsOf(t).length > 0) deeds.push({ name: "reply", label: t.reply ? "Edit reply" : "Reply to the flag", title: "Reply to the flag", body: <ReplyForm act={act} task={t} close={close} /> });
  // Thin proof is checked right on its card, so what they write about stays in view.
  const stays = (d: Deed) => panel || (d.name === "confirm" && thin);
  const now = deeds.find((d) => d.name === form && stays(d));

  // The server refuses a yes after these dates, so say so before anyone tries.
  const expired = !t.offer ? null : today() > p.deadline ? "The deadline has passed, so this can't move anymore. Talk to your professor about who did what."
    : t.offer.kind === "move" && t.offer.from === t.owner_id && (t.offer.due_date ?? t.due_date) < today() ? `The due date in this request has passed. Ask ${nameOf(t.offer.by)} for a new one.` : null;

  const buttons = (list: Deed[]) => (
    <div className={css.end}>
      {list.map((d) => {
        const look = d.main ? strong : panel || d.name === "proof" ? "btn" : second;
        if (stays(d)) return <button key={d.name} type="button" className={look} aria-label={d.aria} onClick={() => setForm(d.name)}>{d.label}</button>;
        return (
          <Pop key={d.name} title={phone ? t.title : d.title} side="right" width={420} open={form === d.name} onOpenChange={(o) => setForm(o ? d.name : null)}
            trigger={<button type="button" className={look} aria-label={d.aria}>{d.label}</button>}
            lead={phone ? (
              <div className="stack" style={{ gap: 12 }}>
                <WhoWhen task={t} colorOf={colorOf} nameOf={nameOf} />
                {isOverdue(t) && <p className="red strong">Overdue since {shortDate(t.due_date)}</p>}
                {d.proof && <CardProof task={t} nameOf={nameOf} />}
              </div>
            ) : undefined}>
            {d.body}
          </Pop>
        );
      })}
    </div>
  );
  if (brief) return buttons(deeds.filter((d) => d.main));

  return (
    <div className="stack">
      {open && t.review_note && <p className={css.words}>{mine && <span className="muted">What needs fixing: </span>}{t.review_note}</p>}
      {t.offer && (t.offer.to === p.me.id ? (
        <div className="stack">
          <p>{nameOf(t.offer.by)} asks you to {t.offer.kind === "join" ? "share this task" : `take over ${t.offer.from === t.owner_id ? "this task" : `${nameOf(t.offer.from)}'s part of this task`}`}. You get {hoursText(offerHours(t, p.me.id, t.offer.kind, t.offer.from))}{t.offer.due_date && `, due ${shortDate(t.offer.due_date)}`}.</p>
          {t.offer.reason && <p className={css.quote}>“{t.offer.reason}”</p>}
          <HoursSplit p={p} nameOf={nameOf} colorOf={colorOf} task={t} draft={t.offer} />
          {expired && <p className="small">{expired}</p>}
          <ErrorNote message={error} />
          <div className={css.end}>
            <button type="button" className={strong} disabled={busy || !!expired} onClick={() => go("accept_offer", "accepted", { seen: versionOf(t) })}><Icon name="check" />Yes, I&apos;ll do it</button>
            <button type="button" className="btn" disabled={busy} onClick={() => go("refuse_offer", "refused")}>No</button>
          </div>
        </div>
      ) : <Asked task={t} act={act} nameOf={nameOf} canCancel={canAsk} />)}
      {mine && isOverdue(t) && !now && <p className="small muted">You can still hand this in. It will be marked as late.</p>}
      {t.status === "submitted" && !now && <AICheck act={act} task={t} />}
      {t.status === "submitted" && !mine && checked && <p className="small muted">You checked this. One more teammate has to check it too.</p>}
      {canCheck && !now && <p className="small">{thin ? thinLine(t, needed) : "Open the proof before you confirm."}</p>}
      {now ? <div className={`${css.panel} enter`} key={now.name}>{panel && <h3>{now.title}</h3>}{now.body}</div> : deeds.length > 0 && buttons(deeds)}
    </div>
  );
}
