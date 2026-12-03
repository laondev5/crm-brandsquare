"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { addTask, deleteTask, updateTask } from "@/lib/queries";
import { ApiError } from "@/lib/api";
import type { Task } from "@/lib/types";

type Result = { tasks: Task[] } | { error: string };

function touched(leadId: number) {
  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/tasks");
  revalidatePath("/agenda");
  revalidatePath("/my-work");
  revalidatePath("/leads");
}

function failure(error: unknown, fallback: string): { error: string } {
  unstable_rethrow(error);
  console.error("[tasks] action failed", error);
  if (error instanceof ApiError) {
    if (error.status < 500) return { error: error.message };
    if (error.code === "bsqf_task_storage") {
      return { error: "Task storage could not be accessed. Refresh Tasks to check the latest state, then ask an administrator to check the WordPress plugin database setup." };
    }
    if (error.code === "bsqf_task_confirmation_unavailable") {
      return { error: "The task was saved, but the follow-up list could not be refreshed. Check Tasks before retrying to avoid a duplicate." };
    }
    if (error.code === "bsqf_task_update_failed") {
      return { error: "The task could not be updated. Refresh Tasks, then ask an administrator to check the WordPress plugin database setup." };
    }
    if (error.code === "bsqf_task_update_confirmation_unavailable") {
      return { error: "The task update could not be confirmed. Refresh Tasks to check whether the change was saved before trying again." };
    }
    if (error.code === "bsqf_task_delete_failed") {
      return { error: "The task could not be deleted. Refresh Tasks, then ask an administrator to check the WordPress plugin database setup." };
    }
  }
  return { error: fallback };
}

export async function addTaskAction(
  leadId: number,
  title: string,
  dueAt: string,
  assignedTo?: number | null
): Promise<Result> {
  try {
    const me = await requireUser();
    if (!title.trim()) return { error: "Give the task a name." };
    const res = await addTask(leadId, title.trim(), dueAt, me, {
      assigned_to: assignedTo || undefined,
    });
    if (!res?.ok || !res.task?.id || !Array.isArray(res.tasks)) {
      return { error: "The CRM could not confirm the task was saved. Check Tasks before trying again to avoid a duplicate." };
    }
    touched(leadId);
    // The capped list can omit a newly created task without a due date.
    const tasks = res.tasks.some((task) => task.id === res.task.id) ? res.tasks : [res.task, ...res.tasks];
    return { tasks };
  } catch (error) {
    return failure(error, "The CRM could not confirm the task was saved. Your entry has been kept. Check Tasks before trying again.");
  }
}

export async function setTaskDoneAction(
  leadId: number,
  taskId: number,
  done: boolean
): Promise<Result> {
  try {
    const me = await requireUser();
    const res = await updateTask(taskId, { done }, me);
    if (!res?.ok || res.task?.id !== taskId || !!res.task.done_at !== done || !Array.isArray(res.tasks)) {
      return { error: "The task update could not be confirmed. Refresh the list before trying again." };
    }
    touched(leadId);
    return { tasks: res.tasks };
  } catch (error) {
    return failure(error, "Could not confirm the task update. Check your connection and refresh before trying again.");
  }
}

export async function deleteTaskAction(leadId: number, taskId: number): Promise<Result> {
  try {
    const me = await requireUser();
    const res = await deleteTask(taskId, me);
    if (!res?.ok || !Array.isArray(res.tasks) || res.tasks.some((task) => task.id === taskId)) {
      return { error: "The task deletion could not be confirmed. Refresh the list before trying again." };
    }
    touched(leadId);
    return { tasks: res.tasks };
  } catch (error) {
    return failure(error, "Could not confirm the task deletion. Check your connection and refresh before trying again.");
  }
}
