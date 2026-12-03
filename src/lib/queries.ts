import "server-only";
import { cache } from "react";
import { api, ApiError } from "./api";
import { DEFAULT_PIPELINE } from "./types";
import type {
  Activity,
  AudiencePreview,
  BulkImportResult,
  BulkLeadRow,
  Campaign,
  CampaignDetail,
  DashUser,
  Quote,
  QuoteCounts,
  QuoteStatus,
  EmailBlocks,
  EmailCampaignDetail,
  EmailCampaignRow,
  EmailSettings,
  LeadEmail,
  LeadRow,
  Note,
  LeadStatus,
  Permission,
  Role,
  Analytics,
  Heatmap,
  Task,
  LeadFile,
  OrgFileCategory,
  SavedView,
  MessageTemplate,
  DuplicateMatch,
  PageSnapshot,
  WaConversation,
  WaThread,
  WaSettings,
  WaMode,
  WaBackupStatus,
  WaBackupBatch,
  MailStatus,
  MailList,
  MailThreadDetail,
  MailSettings,
  Site,
  Pipeline,
  Stage,
  LeadSort,
  MetaDataset,
  MetaEvent,
  Workday,
  PersonName,
  Meeting,
  GoogleSettings,
  AppNotification,
  Announcement,
  Pulse,
  MachineRequest,
  MachineRequestEvent,
  MachineRequestCounts,
  MachineSource,
  ExecutiveReport,
  WaDiagnostics,
  WaMessage,
  WaTemplate,
  WaTemplateInput,
  TeamDay,
  WorkStage,
  Project,
  WorkTask,
  WorkOverview,
  LeadProperty,
  WorkMember,
  KbKind,
  KbItem,
  BlogPost,
  BlogPostSummary,
  BlogPostInput,
  BlogCategory,
  BlogAnalytics,
  BlogPostAnalytics,
  Organization,
  OrganizationCounts,
  OrganizationDetail,
  OrgNote,
  Invoice,
  InvoiceCounts,
  InvoiceStatus,
  Receipt,
  CatalogueItem,
  DocSettings,
  Deal,
  DealDetail,
  DealInput,
  DealList,
  DealNote,
  TaskList,
} from "./types";

/**
 * Every read and write goes through the plugin's REST API. This file is the
 * only place that knows that — pages and actions just call these functions.
 */

/* ---------------- leads ---------------- */

export interface LeadFilter {
  status?: string;
  search?: string;
  /** A sub-admin's own id. Sent to the server, which puts it in the WHERE
   *  clause — scope is never a UI concern. */
  ownerId?: number | null;
  /** Which connected website. "this" means the CRM's own site. */
  siteId?: number | "this" | null;
  /** Narrow to one campaign form. */
  formId?: number | null;
  page?: number;
  perPage?: number;
  /**
   * How to order the list. "next" is the agenda's own ordering (soonest
   * follow-up first) and is not offered as a user-facing choice; the rest are.
   * The server whitelists these — it will not accept a column name.
   */
  sort?: LeadSort | "next";
}

export async function listLeads(f: LeadFilter) {
  return api.get<{
    rows: LeadRow[];
    total: number;
    pages: number;
    page: number;
    /** The threshold the server filtered on, so a badge cannot disagree with the tab. */
    stale_after_days: number;
    /** Server clock, so "quiet for 20 days" is not computed from the browser's. */
    now: string;
    /** Which ordering the server actually applied. */
    sort?: string;
    /**
     * Where this page starts in the whole result set. The list numbers its
     * rows 1..N from here, so row 21 on page 2 reads as 21 rather than
     * restarting at 1 — and the numbering follows whatever sort is applied
     * rather than being tied to the database id.
     */
    offset?: number;
  }>("/leads", {
    status: f.status,
    s: f.search,
    owner: f.ownerId ?? undefined,
    form: f.formId ?? undefined,
    site: f.siteId ?? undefined,
    sort: f.sort,
    page: f.page ?? 1,
    per: f.perPage ?? 20,
  });
}

/* ---------------- connected websites ---------------- */

export interface SiteList {
  sites: Site[];
  /** The CRM's own website, whose leads carry no site id. */
  this_site: {
    name: string;
    url: string;
    leads: number;
    views: number;
    last_visit: string | null;
  };
  /**
   * False when the WordPress plugin on this hub predates traffic reporting.
   * The dashboard is deployed independently of the plugin, so it will always
   * be possible to be running a newer CRM against an older WordPress. When
   * that happens the traffic figures are simply absent from the response —
   * this flag lets the Websites page say so plainly instead of showing zeros
   * that look like a tracking fault, or failing on a missing field.
   */
  traffic_supported: boolean;
  /** The plugin version answering on the hub, so an upload can be confirmed
   *  from the dashboard instead of guessed at. Unknown on older plugins,
   *  which is itself the answer. */
  plugin_version: string | null;
}

/** The response as it arrives: every traffic field is optional, because an
 *  older plugin simply will not send it. */
type RawSiteList = {
  plugin_version?: string;
  sites?: (Omit<Site, "views" | "last_visit"> & { views?: number; last_visit?: string | null })[];
  this_site?: {
    name?: string;
    url?: string;
    leads?: number;
    views?: number;
    last_visit?: string | null;
  };
};

export const listSites = cache(async (actor: DashUser): Promise<SiteList> => {
  const res = (await api.get<RawSiteList>("/sites", { actor_id: actor.id })) ?? {};
  const own = res.this_site ?? {};

  return {
    traffic_supported: own.views !== undefined,
    plugin_version: res.plugin_version ?? null,
    sites: (res.sites ?? []).map((s) => ({
      ...s,
      views: Number(s.views ?? 0),
      last_visit: s.last_visit ?? null,
    })),
    this_site: {
      name: own.name ?? "This website",
      url: own.url ?? "",
      leads: Number(own.leads ?? 0),
      views: Number(own.views ?? 0),
      last_visit: own.last_visit ?? null,
    },
  };
});

/**
 * Adds a website and returns its key. The key is stored hashed on the server,
 * so this response is the only time it can be read — the UI has to show it
 * once and say so.
 */
export async function createSite(actor: DashUser, name: string, url: string) {
  return api.post<{ id: number; name: string; url: string; site_key: string; hub_url: string }>(
    "/sites",
    { name, url, actor_id: actor.id }
  );
}

export async function updateSite(
  actor: DashUser,
  id: number,
  patch: { name?: string; url?: string; status?: "active" | "revoked" }
) {
  await api.patch(`/sites/${id}`, { ...patch, actor_id: actor.id });
}

export async function deleteSite(actor: DashUser, id: number) {
  return api.del<{ ok: boolean; name: string }>(`/sites/${id}`, { actor_id: actor.id });
}

/* ---------------- analytics ---------------- */

/**
 * Traffic figures are readable by everyone signed in — knowing which landing
 * page works is the whole team's business. Only the connection settings are
 * restricted to a super admin.
 */
export const getAnalytics = cache(
  async (days = 30, site: string | number = "all"): Promise<Analytics> => {
    return api.get<Analytics>("/analytics", { days, site });
  }
);

export async function getHeatmap(
  path: string,
  days = 30,
  site: string | number = "all"
): Promise<Heatmap> {
  return api.get<Heatmap>("/analytics/heatmap", { path, days, site });
}

/* ---------------- tasks and files ---------------- */

export async function addTask(
  leadId: number,
  title: string,
  dueAt: string,
  actor: DashUser,
  extra: { detail?: string; priority?: string; assigned_to?: number | null } = {}
) {
  return api.post<{ ok: boolean; id: number; task: Task; tasks: Task[] }>(`/leads/${leadId}/tasks`, {
    title,
    due_at: dueAt,
    ...extra,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function updateTask(
  taskId: number,
  patch: {
    done?: boolean;
    title?: string;
    due_at?: string;
    detail?: string;
    priority?: string;
    assigned_to?: number | null;
  },
  actor: DashUser
) {
  return api.patch<{ ok: boolean; task: Task; tasks: Task[] }>(`/tasks/${taskId}`, {
    ...patch,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function deleteTask(taskId: number, actor: DashUser) {
  return api.del<{ ok: boolean; tasks: Task[] }>(`/tasks/${taskId}`, {
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

/* ---------------- the team's shared task list ---------------- */

export async function listTasks(
  actor: DashUser,
  params: {
    scope?: string;
    assignee?: number | "me" | "none";
    lead_id?: number;
    org_id?: number;
    deal_id?: number;
    q?: string;
    limit?: number;
  } = {}
) {
  return api.get<TaskList>("/tasks", {
    ...params,
    assignee: params.assignee ?? undefined,
    actor_id: actor.id,
  });
}

export async function createTask(
  actor: DashUser,
  input: {
    title: string;
    due_at?: string;
    detail?: string;
    priority?: string;
    assigned_to?: number | null;
    lead_id?: number | null;
    org_id?: number | null;
    deal_id?: number | null;
  }
) {
  return api.post<{ ok: true; id: number; task: Task; tasks: Task[] }>("/tasks", {
    ...input,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function patchTask(
  actor: DashUser,
  id: number,
  patch: {
    done?: boolean;
    title?: string;
    due_at?: string;
    detail?: string;
    priority?: string;
    assigned_to?: number | null;
  }
) {
  return api.patch<{ ok: boolean; task: Task; tasks: Task[] }>(`/tasks/${id}`, {
    ...patch,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function deleteLeadFile(fileId: number, actor: DashUser) {
  return api.del<{ ok: boolean; files: LeadFile[] }>(`/files/${fileId}`, {
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

/** Warns about a lead we already have, before the form is filled in. */
export async function checkDuplicate(email: string, phone: string) {
  return api.get<{ matches: { id: number; name: string; email: string; phone: string; status: string; created_at: string }[] }>(
    "/leads/check",
    { email, phone }
  );
}

/* ---------------- pipeline stages ---------------- */

/**
 * The stage list is configured in WordPress, so it is fetched rather than
 * declared here. Cached for the life of one request via React's cache(), which
 * matters because a single page can ask for it from the layout, the page and
 * two components — this way that is one HTTP call, not four.
 *
 * The fallback is the shipped default rather than an empty list: a pipeline
 * page with no columns would look like "you have no leads" rather than like a
 * failed request.
 */
/**
 * The pipeline to draw. A campaign may carry its own stages, so anything that
 * shows one campaign's leads should pass its id and get that campaign's
 * columns rather than the shared set.
 */
export const getPipeline = cache(async (formId?: number | null): Promise<Pipeline> => {
  try {
    return await api.get<Pipeline>("/stages", formId ? { form: formId } : undefined);
  } catch {
    return DEFAULT_PIPELINE;
  }
});

/** Replaces the shared pipeline every campaign falls back to. */
export async function saveStages(actor: DashUser, stages: Stage[]) {
  return api.post<Pipeline>("/stages", { stages, actor_id: actor.id });
}

/**
 * Replaces one campaign's pipeline, or hands it back to the shared one.
 *
 * The response carries `moved`: how many leads were sitting in a stage the new
 * list no longer has and were rehomed rather than left pointing at nothing.
 */
export async function saveFormStages(
  actor: DashUser,
  formId: number,
  stages: Stage[] | null
) {
  return api.post<Pipeline & { moved?: number }>(`/forms/${formId}/stages`, {
    actor_id: actor.id,
    ...(stages ? { stages } : { inherit: 1 }),
  });
}

/* ---------------- campaigns ---------------- */

export async function listCampaigns(page = 1, per = 20) {
  return api.get<{ rows: Campaign[]; total: number; pages: number; page: number }>("/forms", {
    page,
    per,
  });
}

export async function getCampaign(id: number) {
  try {
    return await api.get<CampaignDetail>(`/forms/${id}`);
  } catch {
    return null;
  }
}

export async function getLeadFull(id: number, ownerId?: number | null) {
  try {
    return await api.get<{
      lead: LeadRow;
      notes: Note[];
      activity: Activity[];
      /** Server clock in unix seconds, for the note edit window. */
      now: number;
      /** Days of silence that count as stale, 0 when the flag is switched off. */
      stale_after_days: number;
      tasks: Task[];
      files: LeadFile[];
    }>(`/leads/${id}`, { owner: ownerId ?? undefined });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function updateNote(leadId: number, noteId: number, body: string, actor: DashUser) {
  await api.patch(`/leads/${leadId}/notes/${noteId}`, {
    body,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function deleteNote(leadId: number, noteId: number, actor: DashUser) {
  await api.del(`/leads/${leadId}/notes/${noteId}`, {
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export interface LeadUpdate {
  status?: LeadStatus;
  assigned_to?: number | null;
  next_action_at?: string | null;
  /** Only honoured by the server while the lead is in the Lost stage. */
  lost_reason?: string;
  company?: string;
  /** Property values to set; a blank value clears one. Keys not sent are left alone. */
  props?: Record<string, string>;
}

export async function updateLead(
  id: number,
  actor: DashUser,
  patch: LeadUpdate,
  ownerId?: number | null
) {
  await api.patch(`/leads/${id}`, {
    ...patch,
    actor_id: actor.id,
    actor_name: actor.name,
    owner: ownerId ?? undefined,
  });
}

/**
 * Permanent — the lead, its notes and its activity trail all go. Emails
 * already sent stay in the campaign record, unlinked. `ownerId` is the
 * sub-admin scope the rest of the lead calls use: the server puts it in the
 * WHERE clause, so someone else's lead is simply not found.
 */
export async function deleteLead(id: number, actor: DashUser, ownerId?: number | null) {
  return api.del<{ ok: boolean; id: number; name: string }>(`/leads/${id}`, {
    actor_id: actor.id,
    actor_name: actor.name,
    owner: ownerId ?? undefined,
  });
}

export async function addNote(id: number, actor: DashUser, body: string) {
  await api.post(`/leads/${id}/notes`, {
    body,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

/* ---------------- team ---------------- */

export type TeamMember = DashUser & { open_leads: number };

export async function listTeam() {
  const res = await api.get<{ users: TeamMember[] }>("/users");
  return res.users;
}

/** Everyone a task can be handed to: the whole team, admins included. */
export async function teamPeople() {
  const res = await api.get<{ users: DashUser[] }>("/users");
  return res.users.filter((u) => u.status === "active");
}

export async function allSubadmins() {
  const res = await api.get<{ users: DashUser[] }>("/users", { scope: "subadmins" });
  return res.users;
}

/**
 * Everyone a lead can be handed to by hand: sub-admins, and admins taking one
 * themselves. Automatic assignment is separate and only ever uses sub-admins.
 */
export async function assignableStaff() {
  const res = await api.get<{ users: DashUser[] }>("/users", { scope: "assignable" });
  return res.users;
}

/**
 * Creates a team member. `role` is sent explicitly and the server checks the
 * creator is allowed to hand it out — an admin cannot mint another admin by
 * posting a different role, which is why actor identity travels with every
 * one of these calls now.
 */
export async function createMember(input: {
  email: string;
  name: string;
  capacity: number;
  createdBy: number;
  permissions: Permission[];
  role?: Role;
}) {
  return api.post<{ id: number; invite_token: string; temp_password: string }>("/users", {
    email: input.email,
    name: input.name,
    role: input.role ?? "subadmin",
    capacity: input.capacity,
    created_by: input.createdBy,
    permissions: input.permissions,
  });
}

export async function setUserStatus(id: number, status: "active" | "disabled", actor: DashUser) {
  await api.patch(`/users/${id}`, { status, actor_id: actor.id });
}

export async function updateMember(
  id: number,
  patch: { name?: string; email?: string; capacity?: number; permissions?: Permission[]; role?: Role },
  actor: DashUser
) {
  await api.patch(`/users/${id}`, { ...patch, actor_id: actor.id });
}

/** Deletes the account and spreads their leads across whoever is left. */
export async function deleteSubadmin(id: number, actor: DashUser) {
  return api.del<{ ok: boolean; reassigned: number; heirs: number; name: string }>(
    `/users/${id}`,
    { actor_id: actor.id, actor_name: actor.name }
  );
}

/* ---------------- email marketing ---------------- */

export async function getEmailSettings() {
  return api.get<EmailSettings>("/email/settings");
}

export async function saveEmailSettings(patch: Partial<EmailSettings>) {
  await api.patch("/email/settings", patch);
}

/**
 * Reachable count, not raw lead count — the server excludes anyone
 * unsubscribed or without an address, and de-duplicates repeat enquirers.
 */
export async function audiencePreview(opts: {
  type: "all" | "form" | "selected";
  formId?: number | null;
  ids?: number[];
  ownerId?: number | null;
}) {
  return api.get<AudiencePreview>("/email/audience", {
    type: opts.type,
    form: opts.formId ?? undefined,
    ids: opts.ids?.length ? opts.ids.join(",") : undefined,
    owner: opts.ownerId ?? undefined,
  });
}

export async function listEmailCampaigns(page = 1, ownerId?: number | null) {
  return api.get<{ rows: EmailCampaignRow[]; total: number; pages: number; page: number }>(
    "/email/campaigns",
    { page, per: 20, owner: ownerId ?? undefined }
  );
}

export async function getEmailCampaign(id: number) {
  try {
    return await api.get<EmailCampaignDetail>(`/email/campaigns/${id}`);
  } catch {
    return null;
  }
}

export async function createEmailCampaign(input: {
  subject: string;
  blocks: EmailBlocks;
  audienceType: "all" | "form" | "selected";
  formId?: number | null;
  ids?: number[];
  ownerId?: number | null;
  send: boolean;
  actor: DashUser;
}) {
  return api.post<{ id: number; audience: number; queued: number }>("/email/campaigns", {
    subject: input.subject,
    blocks: input.blocks,
    audience_type: input.audienceType,
    audience_form_id: input.formId ?? 0,
    audience_ids: input.ids ?? [],
    owner: input.ownerId ?? 0,
    send: input.send,
    actor_id: input.actor.id,
    actor_name: input.actor.name,
  });
}

/* ---------------- manual add / import ---------------- */

/**
 * Shared by a single manual add (one-row array) and a CSV/Excel import
 * (many). ownerId set means "force every row to this sub-admin" — the only
 * form self-assignment takes, since a sub-admin cannot hand a lead to anyone
 * else.
 */
export async function bulkCreateLeads(input: {
  rows: BulkLeadRow[];
  formId?: number | null;
  formName?: string;
  selfAssignTo?: number | null;
  actor: DashUser;
  /** Which permission the plugin checks for a sub-admin actor. */
  context: "manual" | "import";
}) {
  return api.post<BulkImportResult>("/leads/bulk", {
    rows: input.rows,
    form_id: input.formId ?? 0,
    form_name: input.formName ?? "",
    self_assign_to: input.selfAssignTo ?? 0,
    actor_id: input.actor.id,
    actor_name: input.actor.name,
    context: input.context,
  });
}

/* ---------------- WhatsApp ---------------- */

/** Records that someone opened the shared WhatsApp thread for this lead —
 *  the CRM never sees the message itself, only that contact happened. */
export async function logWhatsAppOpen(leadId: number, actor: DashUser, ownerId?: number | null, external = false) {
  return api.post<{ ok: boolean }>(`/leads/${leadId}/whatsapp-open`, {
    actor_id: actor.id,
    actor_name: actor.name,
    owner: ownerId ?? undefined,
    external: external ? 1 : undefined,
  });
}

/* ---------------- per-lead email ---------------- */

export async function getLeadEmails(leadId: number, ownerId?: number | null) {
  try {
    const res = await api.get<{ emails: LeadEmail[] }>(`/leads/${leadId}/emails`, {
      owner: ownerId ?? undefined,
    });
    return res.emails;
  } catch {
    return [];
  }
}

export async function sendLeadEmail(input: {
  leadId: number;
  subject: string;
  blocks: EmailBlocks;
  actor: DashUser;
  ownerId?: number | null;
}) {
  return api.post<{ id: number; audience: number; queued: number }>("/email/campaigns", {
    subject: input.subject,
    blocks: input.blocks,
    audience_type: "selected",
    audience_ids: [input.leadId],
    owner: input.ownerId ?? 0,
    send: true,
    actor_id: input.actor.id,
    actor_name: input.actor.name,
  });
}

/* ---------------- metrics ---------------- */

export interface Metrics {
  byStatus: Partial<Record<LeadStatus, number>>;
  total: number;
  today: number;
  overdue: number;
  unassigned: number;
  /** Open leads with no activity for longer than the threshold below. */
  stale: number;
  stale_after_days: number;
  conversion: number;
  load: { id: number; name: string; open_leads: number; won: number }[];
}

export async function metrics(ownerId?: number | null, siteId?: number | "this" | null) {
  return api.get<Metrics>("/metrics", {
    owner: ownerId ?? undefined,
    site: siteId ?? undefined,
  });
}

/* ---------------- saved views ---------------- */

export const listViews = cache(async (scope: "leads" | "deals" | "tasks" = "leads"): Promise<SavedView[]> => {
  const r = await api.get<{ views: SavedView[] }>("/views", { scope });
  return r.views ?? [];
});

export async function createView(
  actor: DashUser,
  name: string,
  query: string,
  scope: "leads" | "deals" | "tasks" = "leads"
) {
  return api.post<{ ok: true; id: number }>("/views", { name, query, scope, actor_id: actor.id });
}

export async function deleteView(id: number) {
  return api.del<{ ok: true }>(`/views/${id}`);
}

/* ---------------- message templates ---------------- */

export const listTemplates = cache(async (channel?: string): Promise<MessageTemplate[]> => {
  const r = await api.get<{ templates: MessageTemplate[] }>("/templates", { channel });
  return r.templates ?? [];
});

export async function createTemplate(input: {
  actor: DashUser;
  name: string;
  channel: string;
  subject: string;
  body: string;
}) {
  return api.post<{ ok: true; id: number }>("/templates", {
    name: input.name,
    channel: input.channel,
    subject: input.subject,
    body: input.body,
    actor_id: input.actor.id,
  });
}

export async function updateTemplate(id: number, input: { name: string; subject: string; body: string }) {
  return api.patch<{ ok: true; id: number }>(`/templates/${id}`, input);
}

export async function deleteTemplate(id: number) {
  return api.del<{ ok: true }>(`/templates/${id}`);
}

/* ---------------- acting on many leads at once ---------------- */

/**
 * The sub-admin scope is passed as `owner` exactly as it is for a single
 * lead: the plugin puts it in the WHERE clause for every id in turn, so a
 * selection that reaches beyond someone's own leads simply updates fewer
 * rows than were ticked rather than being refused outright.
 */
export async function bulkUpdateLeads(input: {
  ids: number[];
  actor: DashUser;
  status?: string;
  assignedTo?: number | null;
  ownerId?: number | null;
}) {
  return api.post<{ ok: true; updated: number }>("/leads/bulk-update", {
    ids: input.ids,
    status: input.status || undefined,
    assigned_to: input.assignedTo === undefined ? undefined : input.assignedTo,
    actor_id: input.actor.id,
    actor_name: input.actor.name,
    owner: input.ownerId ?? undefined,
  });
}

/* ---------------- duplicate detection ---------------- */

/**
 * Existing leads that share this email, or the tail of this phone number.
 * Wraps checkDuplicate with the typed shape and, more importantly, a failure
 * that returns nothing: a duplicate check that errors must never be able to
 * block someone adding a lead.
 */
export async function checkDuplicates(email: string, phone: string): Promise<DuplicateMatch[]> {
  if (!email && !phone) return [];
  try {
    const r = await checkDuplicate(email, phone);
    return (r.matches ?? []) as DuplicateMatch[];
  } catch {
    return [];
  }
}

/* ---------------- files on a lead ---------------- */

export async function uploadLeadFile(leadId: number, actor: DashUser, file: File) {
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("actor_id", String(actor.id));
  form.append("actor_name", actor.name);
  return api.upload<{ ok: true; files: LeadFile[] }>(`/leads/${leadId}/files`, form);
}

/* ---------------- the page behind a heatmap ---------------- */

/**
 * The saved rendering of one page. Never throws: the heatmap is still worth
 * showing without its backdrop, so a missing or failed snapshot degrades to
 * the plain map rather than taking the screen down.
 */
export async function getSnapshot(
  path: string,
  site: string | number = "all",
  device = "desktop"
): Promise<PageSnapshot | null> {
  try {
    return await api.get<PageSnapshot>("/analytics/snapshot", { path, site, device });
  } catch {
    return null;
  }
}

/* ---------------- WhatsApp ---------------- */

export const getWaConversations = cache(async (search?: string) => {
  return api.get<{ conversations: WaConversation[]; configured: boolean; unread_total: number }>(
    "/whatsapp/conversations",
    { search }
  );
});

export const getWaThread = cache(async (id: number): Promise<WaThread> => {
  return api.get<WaThread>(`/whatsapp/conversations/${id}`);
});

export async function sendWaMessage(id: number, text: string, actor: DashUser) {
  return api.post<{ message: WaConversation }>(`/whatsapp/conversations/${id}/send`, {
    text,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function markWaRead(id: number) {
  return api.post<{ ok: boolean }>(`/whatsapp/conversations/${id}/read`, {});
}

export async function getWaSettings(actor: DashUser): Promise<WaSettings> {
  return api.get<WaSettings>("/whatsapp/settings", { actor_id: actor.id });
}

export async function saveWaSettings(
  actor: DashUser,
  patch: {
    phone_number_id?: string;
    waba_id?: string;
    display_phone?: string;
    verify_token?: string;
    access_token?: string;
    app_secret?: string;
    external_number?: string;
    external_greeting?: string;
  }
): Promise<WaSettings> {
  return api.post<WaSettings>("/whatsapp/settings", { ...patch, actor_id: actor.id });
}

export async function verifyWaSettings(actor: DashUser) {
  return api.post<{ ok: boolean; display_phone_number: string; verified_name: string; quality_rating: string }>(
    "/whatsapp/settings/verify",
    { actor_id: actor.id }
  );
}

export async function getWaDiagnostics(actor: DashUser) {
  return api.get<WaDiagnostics>("/whatsapp/diagnostics", { actor_id: actor.id });
}

/** Subscribes the app to the WhatsApp Business Account, using the saved token. */
export async function subscribeWaApp(actor: DashUser) {
  return api.post<WaDiagnostics>("/whatsapp/subscribe", { actor_id: actor.id });
}

/** The lead's chat in the inbox -- found, or started if there is none. */
export async function openLeadWaChat(leadId: number, actor: DashUser) {
  return api.post<{ conversation_id: number }>(`/leads/${leadId}/whatsapp-chat`, {
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

/**
 * Sends a file to a conversation.
 *
 * Multipart rather than JSON because the bytes have to travel as bytes; in
 * every other respect it matches sendWaMessage, including who gets recorded
 * as having sent it.
 */
export async function sendWaMedia(conversationId: number, actor: DashUser, file: File, caption = "") {
  const form = new FormData();
  form.append("file", file, file.name);
  if (caption) form.append("caption", caption);
  form.append("actor_id", String(actor.id));
  form.append("actor_name", actor.name);
  return api.upload<{ message: WaMessage }>(`/whatsapp/conversations/${conversationId}/media`, form);
}

/**
 * Puts the people behind these conversations on the leads list.
 *
 * The plugin matches each number against the leads already there first, so a
 * customer who has written before is linked to the record they already have
 * rather than gaining a second one.
 */
export async function waConversationsToLeads(actor: DashUser, ids: number[]) {
  return api.post<{ created: number; linked: number; already: number; failed: string[] }>(
    "/whatsapp/conversations/to-leads",
    { ids, actor_id: actor.id, actor_name: actor.name }
  );
}

/**
 * Corrects a typo in a message this business sent.
 *
 * The plugin refuses anything but a plain typed reply — not a template, not
 * an incoming message — whatever this end sends, so the check here is only
 * to give a quicker answer than a round trip to the API.
 */
export async function editWaMessage(actor: DashUser, id: number, text: string) {
  return api.patch<{ message: WaMessage }>(`/whatsapp/messages/${id}`, {
    text,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

/**
 * Removes one message from the CRM's own copy of the conversation.
 *
 * Anyone who can send in the shared inbox can also tidy it — the same
 * permission, not narrowed to admins or to a message's own sender.
 */
export async function deleteWaMessage(actor: DashUser, id: number) {
  return api.del<{ ok: true; message: WaMessage }>(`/whatsapp/messages/${id}`, { actor_id: actor.id });
}

/** Deletes whole conversations, messages and stored files included. The plugin
 *  refuses this for anyone below admin, whatever this end sends. */
export async function deleteWaConversations(actor: DashUser, ids: number[]) {
  return api.post<{ deleted: number }>("/whatsapp/conversations/delete", {
    ids,
    actor_id: actor.id,
  });
}

/* ---------------- WhatsApp: in the CRM, or on the phone ---------------- */

/** How WhatsApp is being worked right now. Cheap and cached per request: the nav, the inbox and the lead page all ask. */
export const getWaMode = cache(async (actorId: number): Promise<WaMode> => {
  return api.get<WaMode>("/whatsapp/mode", { actor_id: actorId });
});

/** The switch. The plugin allows it only to the WhatsApp settings tier, whatever this end sends. */
export async function setWaMode(actor: DashUser, internal: boolean) {
  return api.post<WaMode>("/whatsapp/mode", { internal, actor_id: actor.id });
}

/**
 * Where a lead's chat is, without starting one -- the lead's number in the form
 * WhatsApp's links want, and the conversation if there is history. Failing to
 * ask must not stop the button working, so a lookup that errors is just "none".
 */
export async function getLeadChat(leadId: number, actor: DashUser) {
  try {
    return await api.get<{ conversation_id: number | null; phone: string }>(`/leads/${leadId}/whatsapp-chat`, {
      actor_id: actor.id,
    });
  } catch {
    return { conversation_id: null, phone: "" };
  }
}

export async function getWaBackupStatus(actor: DashUser) {
  return api.get<WaBackupStatus>("/whatsapp/backup", { actor_id: actor.id });
}

/** Copies a few more files still only on Meta onto this site. Called again until `remaining` is 0. */
export async function runWaBackupBatch(actor: DashUser, limit = 10) {
  return api.post<WaBackupBatch>("/whatsapp/backup/media", { limit, actor_id: actor.id });
}

/* ---------------- quotations ---------------- */

export interface QuoteInput {
  lead_id?: number | null;
  conversation_id?: number | null;
  org_id?: number | null;
  customer_name?: string;
  customer_company?: string;
  customer_email?: string;
  customer_phone?: string;
  currency?: string;
  issued_on?: string | null;
  valid_until?: string | null;
  tax_percent?: number;
  status?: QuoteStatus;
  details?: string;
  suitable_for?: string;
  specs?: string;
  notes?: string;
  next_step?: string;
  items?: {
    description: string;
    qty: number;
    unit_price: number;
    note?: string;
    machine_description?: string;
    suitable_for?: string;
    included?: string;
    specs?: string;
    breakdown_url?: string;
    product_video_url?: string;
    machine_model?: string;
    machine_category?: string;
    machine_image_url?: string;
  }[];
}

export async function listQuotes(
  actor: DashUser,
  params: { lead?: number; conversation?: number; status?: string; q?: string; mine?: boolean } = {},
  window?: { limit: number; offset: number }
) {
  return api.get<{ quotes: Quote[]; counts: QuoteCounts; total?: number }>("/quotes", {
    ...params,
    ...window,
    mine: params.mine ? 1 : undefined,
    actor_id: actor.id,
  });
}

export async function getQuote(id: number) {
  return api.get<{ quote: Quote }>(`/quotes/${id}`);
}

export async function createQuote(actor: DashUser, input: QuoteInput) {
  return api.post<{ quote: Quote }>("/quotes", {
    ...input,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function updateQuote(actor: DashUser, id: number, input: QuoteInput) {
  return api.patch<{ quote: Quote }>(`/quotes/${id}`, {
    ...input,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function deleteQuote(actor: DashUser, id: number) {
  return api.del<{ ok: true }>(`/quotes/${id}`, { actor_id: actor.id });
}

/* ---------------- WhatsApp message templates ---------------- */

export async function listWaTemplates(refresh = false) {
  return api.get<{ templates: WaTemplate[]; configured: boolean; sync_error: string }>(
    "/whatsapp/templates",
    { refresh: refresh ? 1 : undefined }
  );
}

export async function createWaTemplate(actor: DashUser, input: WaTemplateInput) {
  return api.post<{ template: WaTemplate }>("/whatsapp/templates", {
    ...input,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function deleteWaTemplate(actor: DashUser, id: number) {
  return api.del<{ ok: true }>(`/whatsapp/templates/${id}`, { actor_id: actor.id });
}

export async function uploadWaTemplateImage(actor: DashUser, file: File) {
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("actor_id", String(actor.id));
  return api.upload<{ url: string }>("/whatsapp/templates/image", form);
}

export async function sendWaTemplate(
  actor: DashUser,
  id: number,
  to: { conversation_id?: number; lead_id?: number },
  values: Record<string, string>
) {
  return api.post<{ conversation_id: number; message: WaMessage }>(`/whatsapp/templates/${id}/send`, {
    ...to,
    values,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

/** Fakes a customer message arriving. The plugin refuses this once a real
 *  Meta connection is configured, so it can only ever be a testing tool, not
 *  a way to plant a fabricated message in a live inbox. */
export async function simulateWaInbound(actor: DashUser, phone: string, text: string, name?: string) {
  return api.post<{ conversation: WaConversation }>("/whatsapp/simulate-inbound", {
    phone,
    text,
    name,
    actor_id: actor.id,
  });
}

/* ---------------- Meta Conversions API ---------------- */

export async function listMetaDatasets(actor: DashUser) {
  return api.get<{ datasets: MetaDataset[]; default_source: string; api_version: string }>(
    "/meta/datasets",
    { actor_id: actor.id }
  );
}

/** The access token is write-only: sent here, never read back. */
export async function createMetaDataset(
  actor: DashUser,
  body: Record<string, unknown>
) {
  return api.post<MetaDataset>("/meta/datasets", { ...body, actor_id: actor.id });
}

export async function updateMetaDataset(
  actor: DashUser,
  id: number,
  body: Record<string, unknown>
) {
  return api.patch<MetaDataset>(`/meta/datasets/${id}`, { ...body, actor_id: actor.id });
}

export async function deleteMetaDataset(actor: DashUser, id: number) {
  return api.del<{ ok: true }>(`/meta/datasets/${id}`, { actor_id: actor.id });
}

/** Sends one event immediately so the connection can be proved. */
export async function testMetaDataset(actor: DashUser, id: number) {
  return api.post<{ ok: true; trace: string; note: string }>(`/meta/datasets/${id}/test`, {
    actor_id: actor.id,
  });
}

export async function listMetaEvents(actor: DashUser, dataset?: number, per = 50) {
  return api.get<{ events: MetaEvent[] }>("/meta/events", {
    actor_id: actor.id,
    dataset: dataset ?? undefined,
    per,
  });
}

export async function flushMetaEvents(actor: DashUser) {
  return api.post<{ ok: true; sent: number; failed: number; error: string }>("/meta/flush", {
    actor_id: actor.id,
  });
}

export async function retryMetaEvents(actor: DashUser) {
  return api.post<{ ok: true; requeued: number; sent: number; failed: number; error: string }>(
    "/meta/retry",
    { actor_id: actor.id }
  );
}

/* ---------------- the working day ---------------- */

export async function getToday(actor: DashUser) {
  return api.get<{ day: string; workday: Workday | null; now: string }>("/workday/today", {
    actor_id: actor.id,
  });
}

export async function signIn(actor: DashUser) {
  return api.post<{ day: string; workday: Workday | null; now: string }>("/workday/sign-in", {
    actor_id: actor.id,
  });
}

/** Signing out is what records the day; the summary is required server-side. */
export async function signOut(
  actor: DashUser,
  body: {
    summary: string;
    blockers?: string;
    plan_tomorrow?: string;
    mood?: string;
    blocker_owner_id?: number | null;
  }
) {
  return api.post<{
    day: string;
    workday: Workday | null;
    /** Set when someone was newly tagged on the blocker, so they can be emailed. */
    tagged?: { name: string; email: string };
  }>("/workday/sign-out", {
    ...body,
    actor_id: actor.id,
  });
}

/** Everyone active, names only — for "who can fix this?". */
export async function listPeopleNames() {
  const res = await api.get<{ users: PersonName[] }>("/users", { scope: "people" });
  return res.users;
}

/** Blockers teammates have tagged this person on, open ones first. */
export async function myBlockers(actor: DashUser) {
  const res = await api.get<{ blockers: Workday[] }>("/work/blockers", { actor_id: actor.id });
  return res.blockers;
}

export async function resolveBlocker(actor: DashUser, workdayId: number, reopen = false) {
  return api.post<{ ok: true }>(`/work/blockers/${workdayId}/resolve`, {
    actor_id: actor.id,
    reopen: reopen ? 1 : 0,
  });
}

/** The MD's report: everything, everyone, one request. */
export async function getExecutive(actor: DashUser, days: number) {
  return api.get<ExecutiveReport>("/executive", { actor_id: actor.id, days });
}

export async function listWorkdays(actor: DashUser, date?: string) {
  return api.get<{ date: string; days: TeamDay[]; manager: boolean }>("/workdays", {
    actor_id: actor.id,
    date,
  });
}

export async function workdayHistory(actor: DashUser, user?: number, days = 14) {
  return api.get<{ history: Workday[] }>("/workday/history", {
    actor_id: actor.id,
    user,
    days,
  });
}

/* ---------------- projects and the board ---------------- */

export async function listProjects(actor: DashUser, status?: string) {
  return api.get<{ projects: Project[]; stages: WorkStage[] }>("/projects", {
    actor_id: actor.id,
    status,
  });
}

export async function saveProject(
  actor: DashUser,
  id: number | null,
  body: Record<string, unknown>
) {
  const payload = { ...body, actor_id: actor.id };
  return id
    ? api.patch<{ ok: true; id: number }>(`/projects/${id}`, payload)
    : api.post<{ ok: true; id: number }>("/projects", payload);
}

export async function deleteProject(actor: DashUser, id: number) {
  return api.del<{ ok: true }>(`/projects/${id}`, { actor_id: actor.id });
}

export async function listWorkTasks(
  actor: DashUser,
  opts: { project?: number; assigned?: number | "me" } = {}
) {
  return api.get<{ tasks: WorkTask[]; stages: WorkStage[] }>("/work-tasks", {
    actor_id: actor.id,
    project: opts.project,
    assigned: opts.assigned,
  });
}

export async function saveWorkTask(
  actor: DashUser,
  id: number | null,
  body: Record<string, unknown>
) {
  const payload = { ...body, actor_id: actor.id };
  return id
    ? api.patch<{ ok: true; task: WorkTask }>(`/work-tasks/${id}`, payload)
    : api.post<{ ok: true; task: WorkTask }>("/work-tasks", payload);
}

export async function deleteWorkTask(actor: DashUser, id: number) {
  return api.del<{ ok: true }>(`/work-tasks/${id}`, { actor_id: actor.id });
}

export async function workOverview(actor: DashUser, date?: string) {
  return api.get<WorkOverview>("/work/overview", { actor_id: actor.id, date });
}

export async function workMember(actor: DashUser, id: number, days = 30) {
  return api.get<WorkMember>(`/work/member/${id}`, { actor_id: actor.id, days });
}

/* ---------------- deleting many leads ---------------- */

export async function bulkDeleteLeads(input: { ids: number[]; actor: DashUser; ownerId?: number | null }) {
  return api.post<{ ok: true; deleted: number }>("/leads/bulk-delete", {
    ids: input.ids,
    actor_id: input.actor.id,
    actor_name: input.actor.name,
    owner: input.ownerId ?? undefined,
  });
}

/* ---------------- lead properties ---------------- */

/** Never throws: a lead page without its custom fields beats no lead page. */
export const getLeadProperties = cache(async (): Promise<LeadProperty[]> => {
  try {
    const res = await api.get<{ properties: LeadProperty[] }>("/lead-properties");
    return res.properties ?? [];
  } catch {
    return [];
  }
});

export async function saveLeadProperties(actor: DashUser, properties: LeadProperty[]) {
  return api.post<{ properties: LeadProperty[] }>("/lead-properties", {
    properties,
    actor_id: actor.id,
  });
}

export async function appendLeadProperties(
  actor: DashUser,
  labels: string[],
  items: { label: string; type: string; options?: string[] }[] = []
) {
  return api.post<{ properties: LeadProperty[] }>("/lead-properties/append", {
    labels,
    items,
    actor_id: actor.id,
  });
}

/* ---------------- response templates and FAQs ---------------- */

export async function listKb(kind: KbKind) {
  const res = await api.get<{ items: KbItem[] }>("/kb", { kind });
  return res.items ?? [];
}

export async function createKb(
  actor: DashUser,
  input: { kind: KbKind; section: string; title: string; body: string }
) {
  return api.post<{ item: KbItem }>("/kb", { ...input, actor_id: actor.id, actor_name: actor.name });
}

export async function updateKb(
  actor: DashUser,
  id: number,
  input: { section?: string; title?: string; body?: string; sort_order?: number }
) {
  return api.patch<{ item: KbItem }>(`/kb/${id}`, { ...input, actor_id: actor.id, actor_name: actor.name });
}

export async function deleteKb(actor: DashUser, id: number) {
  return api.del<{ ok: true }>(`/kb/${id}`, { actor_id: actor.id });
}

/* ---------------- blog ---------------- */

export async function listBlogPosts(
  actor: DashUser,
  f: { status?: string; search?: string; page?: number; category?: number }
) {
  return api.get<{
    posts: BlogPostSummary[];
    total: number;
    pages: number;
    page: number;
    by_status: Record<string, number>;
    site_url: string;
  }>("/blog/posts", {
    actor_id: actor.id,
    status: f.status,
    s: f.search,
    page: f.page,
    category: f.category,
  });
}

export async function getBlogPost(actor: DashUser, id: number) {
  return api.get<{ post: BlogPost }>(`/blog/posts/${id}`, { actor_id: actor.id });
}

export async function getBlogMeta(actor: DashUser) {
  return api.get<{ used_keywords: string[]; site_url: string }>("/blog/meta", { actor_id: actor.id });
}

export async function saveBlogPost(actor: DashUser, id: number | null, input: BlogPostInput) {
  const body = { ...input, actor_id: actor.id, actor_name: actor.name };
  return id
    ? api.patch<{ post: BlogPost }>(`/blog/posts/${id}`, body)
    : api.post<{ post: BlogPost }>("/blog/posts", body);
}

export async function trashBlogPost(actor: DashUser, id: number) {
  return api.del<{ ok: true }>(`/blog/posts/${id}`, { actor_id: actor.id });
}

export async function listBlogCategories(actor: DashUser) {
  return api.get<{ categories: BlogCategory[]; default_id: number }>("/blog/categories", {
    actor_id: actor.id,
  });
}

export async function saveBlogCategory(
  actor: DashUser,
  id: number | null,
  input: { name: string; slug?: string; description?: string; parent?: number }
) {
  const body = { ...input, actor_id: actor.id };
  return id
    ? api.patch<{ category: BlogCategory }>(`/blog/categories/${id}`, body)
    : api.post<{ category: BlogCategory }>("/blog/categories", body);
}

export async function deleteBlogCategory(actor: DashUser, id: number) {
  return api.del<{ ok: true }>(`/blog/categories/${id}`, { actor_id: actor.id });
}

export async function uploadBlogImage(actor: DashUser, file: File, alt = "") {
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("actor_id", String(actor.id));
  if (alt) form.append("alt", alt);
  return api.upload<{ id: number; url: string }>("/blog/media", form);
}

export async function getBlogAnalytics(actor: DashUser, days = 30) {
  return api.get<BlogAnalytics>("/blog/analytics", { actor_id: actor.id, days });
}

export async function getBlogPostAnalytics(actor: DashUser, id: number, days = 30) {
  return api.get<BlogPostAnalytics>(`/blog/posts/${id}/analytics`, { actor_id: actor.id, days });
}

/* ---------------- meetings ---------------- */

export async function listMeetings(
  actor: DashUser,
  opts: { when?: "upcoming" | "past"; all?: boolean; markSeen?: boolean } = {}
) {
  return api.get<{
    meetings: Meeting[];
    now: string;
    google?: { connected: boolean; account: string };
  }>("/meetings", {
    actor_id: actor.id,
    when: opts.when ?? "upcoming",
    all: opts.all ? 1 : undefined,
    mark_seen: opts.markSeen ? 1 : undefined,
  });
}

export interface MeetingInput {
  title?: string;
  agenda?: string;
  start_at?: string;
  duration_min?: number;
  meet_url?: string;
  people?: number[];
}

/** The CRM's own address rides along, so the plugin's reminder emails can link back. */
const crmUrl = () => process.env.APP_URL ?? "";

export async function createMeeting(actor: DashUser, body: MeetingInput) {
  return api.post<{ ok: true; meeting: Meeting; emailed: number }>("/meetings", {
    ...body,
    actor_id: actor.id,
    crm_url: crmUrl(),
  });
}

export async function updateMeeting(actor: DashUser, id: number, body: MeetingInput) {
  return api.patch<{ ok: true; meeting: Meeting }>(`/meetings/${id}`, {
    ...body,
    actor_id: actor.id,
    crm_url: crmUrl(),
  });
}

export async function cancelMeeting(actor: DashUser, id: number) {
  return api.post<{ ok: true }>(`/meetings/${id}/cancel`, { actor_id: actor.id });
}

/** Send the reminder early, instead of waiting for the automatic ten minutes. */
export async function sendMeetingReminder(actor: DashUser, id: number) {
  return api.post<{ ok: true; sent: number }>(`/meetings/${id}/remind`, { actor_id: actor.id });
}

/** About to start or running, plus unseen invites. Also nudges the reminder sender. */
export async function meetingsSoon(actor: DashUser) {
  return api.get<{ soon: Meeting[]; invites: Meeting[]; now: string }>("/meetings/soon", {
    actor_id: actor.id,
  });
}

export async function markMeetingSeen(actor: DashUser, id: number) {
  return api.post<{ ok: true }>(`/meetings/${id}/seen`, { actor_id: actor.id });
}

/* ---------------- the Google account for meetings (super admin / IT) ---------------- */

export async function getGoogleSettings(actor: DashUser) {
  return api.get<GoogleSettings>("/google/settings", { actor_id: actor.id });
}

export async function saveGoogleSettings(actor: DashUser, body: { client_id: string; client_secret?: string }) {
  return api.post<GoogleSettings>("/google/settings", { ...body, actor_id: actor.id });
}

export async function exchangeGoogleCode(actor: DashUser, code: string, redirectUri: string) {
  return api.post<GoogleSettings>("/google/exchange", { code, redirect_uri: redirectUri, actor_id: actor.id });
}

export async function disconnectGoogle(actor: DashUser) {
  return api.post<GoogleSettings>("/google/disconnect", { actor_id: actor.id });
}

export async function testGoogle(actor: DashUser) {
  return api.post<{ ok: true; calendar: string }>("/google/test", { actor_id: actor.id });
}

/* ---------------- the email inbox ---------------- */

export interface MailListParams {
  filter?: "" | "unread" | "new";
  search?: string;
  lead?: number;
  page?: number;
  per_page?: number;
}

export async function getMailList(actor: DashUser, p: MailListParams = {}) {
  return api.get<MailList>("/mail/threads", { ...p, actor_id: actor.id });
}

export async function getMailThread(actor: DashUser, id: number) {
  return api.get<MailThreadDetail>(`/mail/threads/${id}`, { actor_id: actor.id });
}

export async function markMailRead(actor: DashUser, id: number) {
  return api.post<{ ok: boolean }>(`/mail/threads/${id}/read`, { actor_id: actor.id });
}

export async function sendMailMessage(
  actor: DashUser,
  input: { thread_id?: number | null; to?: string; cc?: string; subject?: string; text: string }
) {
  return api.post<{ ok: true; thread_id: number | null; sent_id: string }>("/mail/send", {
    ...input,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function deleteMailThreads(actor: DashUser, ids: number[]) {
  return api.post<{ removed: number }>("/mail/threads/delete", { ids, actor_id: actor.id });
}

export async function mailThreadsToLeads(actor: DashUser, ids: number[]) {
  return api.post<{ created: number; linked: number; already: number; failed: string[] }>(
    "/mail/threads/to-leads",
    { ids, actor_id: actor.id, actor_name: actor.name }
  );
}

export async function getMailPulse(actor: DashUser, thread?: number) {
  return api.get<{ sig: string; importing: boolean; imported: number; error: string }>("/mail/pulse", {
    actor_id: actor.id,
    thread,
  });
}

export async function syncMail(actor: DashUser) {
  return api.post<{ status: MailStatus }>("/mail/sync", { actor_id: actor.id });
}

export async function getMailSettings(actor: DashUser) {
  return api.get<MailSettings>("/mail/settings", { actor_id: actor.id });
}

export async function saveMailSettings(
  actor: DashUser,
  patch: { sync_days?: number; visibility?: string; from_name?: string; signature?: string }
) {
  return api.post<MailSettings>("/mail/settings", { ...patch, actor_id: actor.id });
}

export async function wipeMail(actor: DashUser) {
  return api.post<MailSettings>("/mail/wipe", { actor_id: actor.id });
}

/* ---------------- notifications and announcements ---------------- */

export async function pulse(actor: DashUser) {
  return api.get<Pulse>("/pulse", { actor_id: actor.id });
}

export async function listNotifications(actor: DashUser, limit = 40) {
  return api.get<{ notifications: AppNotification[]; unread: number }>("/notifications", { actor_id: actor.id, limit });
}

export async function readNotifications(actor: DashUser, opts: { ids?: number[]; all?: boolean }) {
  return api.post<{ ok: true; unread: number }>("/notifications/read", {
    actor_id: actor.id,
    ids: opts.ids ?? [],
    all: opts.all ? 1 : 0,
  });
}

export async function listAnnouncements(actor: DashUser) {
  return api.get<{ published: Announcement[]; scheduled: Announcement[]; can_post: boolean }>("/announcements", {
    actor_id: actor.id,
  });
}

export interface AnnouncementInput {
  title: string;
  body: string;
  audience: "all" | "people";
  people?: number[];
  /** Blank posts now. */
  publish_at?: string;
  send_email?: boolean;
}

export async function saveAnnouncement(actor: DashUser, id: number | null, body: AnnouncementInput) {
  const payload = { ...body, send_email: body.send_email ? 1 : 0, actor_id: actor.id, crm_url: process.env.APP_URL ?? "" };
  return id
    ? api.patch<{ ok: true; announcement: Announcement; recipients: number }>(`/announcements/${id}`, payload)
    : api.post<{ ok: true; announcement: Announcement; recipients: number }>("/announcements", payload);
}

export async function cancelAnnouncement(actor: DashUser, id: number) {
  return api.post<{ ok: true }>(`/announcements/${id}/cancel`, { actor_id: actor.id });
}

/* ---------------- machine requests ---------------- */

export interface MachineRequestFilters {
  view?: string;
  q?: string;
  mine?: boolean;
  page?: number;
  /** Only the requests raised for one lead. */
  lead?: number;
}

export async function listMachineRequests(actor: DashUser, f: MachineRequestFilters = {}) {
  return api.get<{
    requests: MachineRequest[];
    total: number;
    pages: number;
    page: number;
    counts: MachineRequestCounts;
    can_edit: boolean;
  }>("/machine-requests", {
    actor_id: actor.id,
    view: f.view || undefined,
    q: f.q || undefined,
    mine: f.mine ? 1 : undefined,
    lead: f.lead || undefined,
    page: f.page && f.page > 1 ? f.page : undefined,
  });
}

export async function machineRequestMeta(actor: DashUser) {
  return api.get<{
    statuses: { key: string; label: string }[];
    breakdown: { key: string; label: string }[];
    sources: MachineSource[];
    counts: MachineRequestCounts;
  }>("/machine-requests/meta", { actor_id: actor.id });
}

/** The whole list, in order. Anything still in use is retired rather than dropped. */
export async function saveMachineSources(actor: DashUser, sources: MachineSource[]) {
  return api.post<{ sources: MachineSource[] }>("/machine-requests/sources", {
    actor_id: actor.id,
    sources: sources.map((s) => ({ key: s.key || undefined, label: s.label, archived: s.archived ? 1 : 0 })),
  });
}

export async function getMachineRequest(actor: DashUser, id: number) {
  return api.get<{ request: MachineRequest; log: MachineRequestEvent[]; can_edit: boolean }>(
    `/machine-requests/${id}`,
    { actor_id: actor.id }
  );
}

export type MachineRequestInput = Partial<
  Pick<
    MachineRequest,
    | "phone"
    | "name"
    | "company"
    | "email"
    | "country"
    | "source"
    | "machine"
    | "requirements"
    | "capacity"
    | "notes"
    | "status"
    | "breakdown_status"
    | "breakdown_link"
    | "last_update"
    | "next_action"
  >
> & {
  assigned_procurement?: number | null;
  assigned_sales?: number | null;
  request_date?: string;
  lead_id?: number | null;
};

export async function saveMachineRequest(actor: DashUser, id: number | null, body: MachineRequestInput) {
  const payload = { ...body, actor_id: actor.id };
  return id
    ? api.patch<{ ok: true; request: MachineRequest }>(`/machine-requests/${id}`, payload)
    : api.post<{ ok: true; request: MachineRequest }>("/machine-requests", payload);
}

export async function addMachineRequestNote(actor: DashUser, id: number, note: string) {
  return api.post<{ request: MachineRequest; log: MachineRequestEvent[] }>(
    `/machine-requests/${id}/note`,
    { actor_id: actor.id, note }
  );
}

export async function deleteMachineRequest(actor: DashUser, id: number) {
  return api.del<{ ok: true }>(`/machine-requests/${id}`, { actor_id: actor.id });
}

/* ---------------- organisations ---------------- */

export interface OrganizationInput {
  name?: string;
  org_type?: string;
  org_type_other?: string;
  sector?: string;
  website?: string;
  country?: string;
  location?: string;
  contact_name?: string;
  contact_email?: string;
  contact_phone?: string;
  source?: string;
  status?: string;
  notes?: string;
  assigned_to?: number | null;
}

export async function listOrganizations(
  actor: DashUser,
  params: {
    status?: string;
    type?: string;
    q?: string;
    owner?: number;
    sort?: "recent" | "name" | "quiet";
  } = {}
) {
  return api.get<{
    organizations: Organization[];
    counts: OrganizationCounts;
    types: { key: string; label: string }[];
    statuses: { key: string; label: string }[];
  }>("/organizations", {
    ...params,
    owner: params.owner || undefined,
    actor_id: actor.id,
  });
}

export async function getOrganization(actor: DashUser, id: number) {
  return api.get<{ organization: OrganizationDetail }>(`/organizations/${id}`, { actor_id: actor.id });
}

export async function createOrganization(actor: DashUser, input: OrganizationInput) {
  return api.post<{ organization: OrganizationDetail }>("/organizations", {
    ...input,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function updateOrganization(actor: DashUser, id: number, input: OrganizationInput) {
  return api.patch<{ organization: OrganizationDetail }>(`/organizations/${id}`, {
    ...input,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

/**
 * A company file sent through the dashboard.
 *
 * This is the fallback route: it only works for files small enough to survive
 * the host's request ceiling, so the browser tries the direct pass
 * (orgFilePass) first and comes here only when that is refused.
 */
export async function uploadOrgFile(orgId: number, actor: DashUser, file: File, category?: OrgFileCategory) {
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("actor_id", String(actor.id));
  form.append("actor_name", actor.name);
  if (category) form.append("category", category);
  return api.upload<{ ok: true; files: LeadFile[] }>(`/organizations/${orgId}/files`, form);
}

export async function deleteOrganization(actor: DashUser, id: number) {
  return api.del<{ ok: true }>(`/organizations/${id}`, { actor_id: actor.id });
}

export async function addOrgNote(actor: DashUser, id: number, body: string) {
  return api.post<{ ok: true; note: OrgNote }>(`/organizations/${id}/notes`, {
    body,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function deleteOrgNote(actor: DashUser, id: number, noteId: number) {
  return api.del<{ ok: true }>(`/organizations/${id}/notes/${noteId}`, { actor_id: actor.id });
}

/* ---------------- invoices ---------------- */

export interface InvoiceInput {
  invoice_no?: string;
  quote_id?: number | null;
  org_id?: number | null;
  lead_id?: number | null;
  customer_name?: string;
  customer_company?: string;
  customer_location?: string;
  customer_email?: string;
  customer_phone?: string;
  currency?: string;
  issued_on?: string | null;
  valid_until?: string | null;
  tax_percent?: number;
  bank_name?: string;
  bank_account_name?: string;
  bank_account_number?: string;
  bank_swift?: string;
  bank_currency?: string;
  payment_terms?: string;
  notes?: string;
  next_step?: string;
  status?: InvoiceStatus;
  items?: {
    description: string;
    qty: number;
    unit_price: number;
    machine_description?: string;
    suitable_for?: string;
    included?: string;
    specs?: string;
    breakdown_url?: string;
    product_video_url?: string;
    machine_model?: string;
    machine_category?: string;
    machine_image_url?: string;
  }[];
}

export async function listInvoices(
  actor: DashUser,
  params: { status?: string; org?: number; q?: string; mine?: boolean } = {},
  window?: { limit: number; offset: number }
) {
  return api.get<{
    invoices: Invoice[];
    counts: InvoiceCounts;
    statuses: { key: string; label: string }[];
    total?: number;
  }>("/invoices", {
    ...params,
    ...window,
    org: params.org || undefined,
    mine: params.mine ? 1 : undefined,
    actor_id: actor.id,
  });
}

export async function getInvoice(id: number) {
  return api.get<{ invoice: Invoice }>(`/invoices/${id}`);
}

export async function createInvoice(actor: DashUser, input: InvoiceInput) {
  return api.post<{ invoice: Invoice }>("/invoices", {
    ...input,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function invoiceFromQuote(actor: DashUser, quoteId: number) {
  return api.post<{ invoice: Invoice; existing: boolean }>(`/invoices/from-quote/${quoteId}`, {
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function updateInvoice(actor: DashUser, id: number, input: InvoiceInput) {
  return api.patch<{ invoice: Invoice }>(`/invoices/${id}`, {
    ...input,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function deleteInvoice(actor: DashUser, id: number) {
  return api.del<{ ok: true }>(`/invoices/${id}`, { actor_id: actor.id });
}

/* ---------------- receipts ---------------- */

export interface ReceiptInput {
  receipt_no?: string;
  invoice_id?: number | null;
  org_id?: number | null;
  lead_id?: number | null;
  customer_name?: string;
  customer_company?: string;
  customer_email?: string;
  customer_phone?: string;
  currency?: string;
  receipt_date?: string | null;
  payment_date?: string | null;
  amount_received?: number;
  share_percent?: number;
  order_total?: number;
  payment_method?: string;
  payment_reference?: string;
  summary?: string;
  terms?: string;
  notes?: string;
  items?: {
    description: string;
    qty: number;
    line_total: number;
    machine_description?: string;
    suitable_for?: string;
    included?: string;
    specs?: string;
    breakdown_url?: string;
    product_video_url?: string;
    machine_model?: string;
    machine_category?: string;
    machine_image_url?: string;
  }[];
}

export async function listReceipts(
  actor: DashUser,
  params: { invoice?: number; org?: number; q?: string } = {},
  window?: { limit: number; offset: number }
) {
  return api.get<{ receipts: Receipt[]; total?: number }>("/receipts", {
    ...params,
    ...window,
    invoice: params.invoice || undefined,
    org: params.org || undefined,
    actor_id: actor.id,
  });
}

export async function getReceipt(id: number) {
  return api.get<{ receipt: Receipt }>(`/receipts/${id}`);
}

export async function createReceipt(actor: DashUser, input: ReceiptInput) {
  return api.post<{ receipt: Receipt }>("/receipts", {
    ...input,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function receiptFromInvoice(actor: DashUser, invoiceId: number) {
  return api.post<{ receipt: Receipt }>(`/receipts/from-invoice/${invoiceId}`, {
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function updateReceipt(actor: DashUser, id: number, input: ReceiptInput) {
  return api.patch<{ receipt: Receipt }>(`/receipts/${id}`, {
    ...input,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function deleteReceipt(actor: DashUser, id: number) {
  return api.del<{ ok: true }>(`/receipts/${id}`, { actor_id: actor.id });
}

/* ---------------- catalogue ---------------- */

export interface CatalogueInput {
  name?: string;
  model?: string;
  category?: string;
  description?: string;
  suitable_for?: string;
  specs?: string;
  /** What comes with the machine, one delivery per line. */
  included?: string;
  breakdown_url?: string;
  product_video_url?: string;
  price?: number;
  currency?: string;
  image_url?: string;
  active?: boolean;
  position?: number;
}

export async function listCatalogue(
  params: { active?: boolean; category?: string; q?: string } = {}
) {
  return api.get<{ items: CatalogueItem[]; categories: string[] }>("/catalogue", {
    active: params.active === undefined ? undefined : params.active ? 1 : 0,
    category: params.category,
    q: params.q,
  });
}

export async function getCatalogueItem(id: number) {
  return api.get<{ item: CatalogueItem }>(`/catalogue/${id}`);
}

export async function createCatalogueItem(actor: DashUser, input: CatalogueInput) {
  return api.post<{ item: CatalogueItem }>("/catalogue", { ...input, actor_id: actor.id });
}

/**
 * Add a machine only if the catalogue does not already carry it.
 *
 * The check is the plugin's, not ours: it compares the model, then the name,
 * inside a lock, so two people clicking "Add to catalogue" on the same
 * quotation on the same day produce one machine rather than two. The answer
 * says which happened, and the screen is honest about it.
 */
export async function addCatalogueItemIfAbsent(actor: DashUser, input: CatalogueInput) {
  return api.post<{ item: CatalogueItem; existing: boolean }>("/catalogue", {
    ...input,
    actor_id: actor.id,
    if_absent: 1,
  });
}

export async function updateCatalogueItem(actor: DashUser, id: number, input: CatalogueInput) {
  return api.patch<{ item: CatalogueItem }>(`/catalogue/${id}`, { ...input, actor_id: actor.id });
}

export async function deleteCatalogueItem(actor: DashUser, id: number) {
  return api.del<{ ok: true }>(`/catalogue/${id}`, { actor_id: actor.id });
}

/* ---------------- document settings ---------------- */

export async function getDocSettings() {
  return api.get<{ settings: DocSettings }>("/documents/settings");
}

export async function saveDocSettings(actor: DashUser, input: Partial<DocSettings>) {
  return api.post<{ settings: DocSettings }>("/documents/settings", { ...input, actor_id: actor.id });
}

/* ---------------- deals ---------------- */

export async function listDeals(
  actor: DashUser,
  params: {
    stage?: string;
    owner?: number;
    org_id?: number;
    lead_id?: number;
    q?: string;
    sort?: "recent" | "amount" | "close" | "created";
  } = {}
) {
  return api.get<DealList>("/deals", {
    ...params,
    owner: params.owner || undefined,
    actor_id: actor.id,
  });
}

export async function getDeal(actor: DashUser, id: number) {
  return api.get<{ deal: DealDetail }>(`/deals/${id}`, { actor_id: actor.id });
}

export async function createDeal(actor: DashUser, input: DealInput) {
  return api.post<{ ok: true; id: number; deal: Deal }>("/deals", {
    ...input,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function updateDeal(
  actor: DashUser,
  id: number,
  patch: Partial<DealInput> & { lost_reason?: string }
) {
  return api.patch<{ ok: true; id: number; deal: Deal }>(`/deals/${id}`, {
    ...patch,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function deleteDeal(actor: DashUser, id: number) {
  return api.del<{ ok: true }>(`/deals/${id}`, { actor_id: actor.id });
}

export async function addDealNote(actor: DashUser, id: number, body: string) {
  return api.post<{ ok: true; note: DealNote }>(`/deals/${id}/notes`, {
    body,
    actor_id: actor.id,
    actor_name: actor.name,
  });
}

export async function deleteDealNote(actor: DashUser, id: number, noteId: number) {
  return api.del<{ ok: true }>(`/deals/${id}/notes/${noteId}`, {
    actor_id: actor.id,
    actor_name: actor.name,
  });
}
