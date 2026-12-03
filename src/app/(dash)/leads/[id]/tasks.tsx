"use client";

import { useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { useToast } from "@/components/toast-provider";
import { addTaskAction, deleteTaskAction, setTaskDoneAction } from "@/app/actions/tasks";
import type { DashUser, Task } from "@/lib/types";

/**
 * Follow-ups on a lead.
 *
 * The lead's next-action date is kept in step with the earliest open task by
 * the plugin, so ticking one off here is what moves the lead on the agenda and
 * off the overdue list — the two are the same fact, not two things to keep in
 * sync by hand.
 */
export default function Tasks({
  leadId,
  initial,
  people = [],
  meId = 0,
}: {
  leadId: number;
  initial: Task[];
  people?: DashUser[];
  meId?: number;
}) {
  const [tasks, setTasks] = useState<Task[]>(initial);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [assignee, setAssignee] = useState(String(meId));
  const { notify, dismiss } = useToast();
  const [busy, startTransition] = useTransition();

  const run = (fn: () => Promise<{ tasks: Task[] } | { error: string }>, onSuccess?: () => void) => {
    if (busy) return;
    dismiss();
    startTransition(async () => {
      try {
        const res = await fn();
        if (res && "error" in res) notify(res.error);
        else if (res && "tasks" in res && Array.isArray(res.tasks)) {
          setTasks(res.tasks);
          onSuccess?.();
        } else {
          notify("The change could not be confirmed. Refresh Tasks before trying again; your entry has been kept.");
        }
      } catch (error) {
        unstable_rethrow(error);
        notify("The connection was interrupted. Your entry has been kept. Check Tasks before trying again.");
      }
    });
  };

  const open = tasks.filter((t) => !t.done_at);
  const done = tasks.filter((t) => t.done_at);

  return (
    <div className="card">
      <h2>Follow-ups</h2>

      <form
        className="row"
        style={{ marginBottom: 14 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) {
            notify("Give the follow-up a name.");
            return;
          }
          run(() => addTaskAction(leadId, title, due, Number(assignee) || meId), () => {
            setTitle("");
            setDue("");
            setAssignee(String(meId));
            notify("Follow-up added.", "success");
          });
        }}
      >
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Call back about the deposit…"
          style={{ flex: 1, minWidth: 180 }}
          aria-label="What needs doing"
        />
        <input
          type="datetime-local"
          value={due}
          onChange={(e) => setDue(e.target.value)}
          style={{ width: 210 }}
          aria-label="When it is due"
        />
        {people.length > 0 && (
          <select
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
            style={{ width: 150 }}
            aria-label="Who it is for"
          >
            {meId > 0 && !people.some((person) => person.id === meId) && <option value={meId}>Me</option>}
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id === meId ? "Me" : p.name}
              </option>
            ))}
          </select>
        )}
        <button type="submit" className="btn" disabled={busy}>
          {busy ? "Adding…" : "Add"}
        </button>
      </form>

      {open.length === 0 && done.length === 0 ? (
        <p className="empty" style={{ padding: "18px 0" }}>
          Nothing scheduled. Adding one here sets the lead&rsquo;s next action date.
        </p>
      ) : (
        <ul className="tasklist">
          {[...open, ...done].map((t) => {
            const overdue = !t.done_at && t.due_at && new Date(t.due_at.replace(" ", "T")) < new Date();
            return (
              <li key={t.id} className={t.done_at ? "is-done" : ""}>
                <label>
                  <input
                    type="checkbox"
                    checked={!!t.done_at}
                    disabled={busy}
                    onChange={(e) => run(() => setTaskDoneAction(leadId, t.id, e.target.checked))}
                  />
                  <span className="tasklist__title">{t.title}</span>
                </label>
                {(t.due_at || t.assignee) && (
                  <span className={`tasklist__due${overdue ? " is-over" : ""}`}>
                    {t.assignee ? `${t.assignee} · ` : ""}
                    {t.due_at ? fmt(t.due_at) : "No date"}
                  </span>
                )}
                <button
                  className="btn danger sm"
                  disabled={busy}
                  aria-label={`Remove ${t.title}`}
                  onClick={() => run(() => deleteTaskAction(leadId, t.id))}
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function fmt(d: string) {
  const dt = new Date(d.replace(" ", "T"));
  return isNaN(dt.getTime())
    ? d
    : dt.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
