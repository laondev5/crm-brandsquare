/**
 * The ranks, as stored. "subadmin" is shown as Sales rep everywhere people
 * read it; the stored key stays so existing accounts keep working.
 */
export type Role = "superadmin" | "it" | "admin" | "md" | "subadmin" | "author";

/** The admin tiers see and change the whole CRM; only what they can administer differs. */
export function isAdminRole(role: Role): boolean {
  return role === "superadmin" || role === "it" || role === "admin";
}

/** The top tier: websites, WhatsApp and ad credentials, and admin accounts. */
export function isSuperRole(role: Role): boolean {
  return role === "superadmin" || role === "it";
}

/** Who can read across the whole team: management and the MD. */
export function canOversee(role: Role): boolean {
  return isAdminRole(role) || role === "md";
}

/**
 * Who may create, change or delete an account at a given level. A super admin
 * manages anyone; the IT officer anyone but a super admin; an admin sales reps
 * and authors only. The plugin enforces this too — hiding a button is
 * convenience, not the check.
 */
export function canManageRole(actor: Role, target: Role): boolean {
  if (actor === "superadmin") return true;
  if (actor === "it") return target !== "superadmin";
  if (actor === "admin") return target === "subadmin" || target === "author";
  return false;
}

/** Who can work on the blog: authors, and both admin tiers. */
export function isBlogRole(role: Role): boolean {
  return role === "author" || isAdminRole(role);
}

export const ROLE_LABEL: Record<Role, string> = {
  superadmin: "Super admin",
  it: "IT officer",
  admin: "Admin",
  md: "MD",
  subadmin: "Sales rep",
  author: "Author",
};

/** A website whose enquiries land in this CRM. */
export interface Site {
  id: number;
  name: string;
  url: string;
  status: "active" | "revoked";
  created_at: string;
  last_seen_at: string | null;
  leads: number;
  /** Pageviews received from this website. Zero with leads arriving means the
   *  site is connected but not sending its traffic yet. */
  views: number;
  last_visit: string | null;
}
export type UserStatus = "invited" | "active" | "disabled";

/**
 * A stage key. Deliberately a plain string rather than a union: the pipeline
 * is configurable in WordPress, so the set of valid values is not knowable at
 * compile time. Anything that needs to know what a stage *means* asks the
 * Pipeline object below rather than comparing against a literal.
 */
export type LeadStatus = string;

export interface Stage {
  key: LeadStatus;
  label: string;
  /** Chance of closing from here, 0–100. What makes a forecast weighted. */
  probability: number;
  colour: string;
  type: "open" | "won" | "lost";
}

/** The orderings a person can pick from the leads list. */
export type LeadSort = "newest" | "oldest" | "name" | "name_desc" | "recent" | "quiet";

export const LEAD_SORTS: { key: LeadSort; label: string }[] = [
  { key: "newest", label: "Newest first" },
  { key: "oldest", label: "Oldest first" },
  { key: "name", label: "Name A–Z" },
  { key: "name_desc", label: "Name Z–A" },
  { key: "recent", label: "Recently active" },
  { key: "quiet", label: "Quietest first" },
];

export function isLeadSort(v: string | undefined): v is LeadSort {
  return !!v && LEAD_SORTS.some((s) => s.key === v);
}

/* ---------------- the working day and the board ---------------- */

/** One person's record of one day. */
export interface Workday {
  id?: number;
  user_id: number;
  name?: string;
  work_date: string;
  signed_in_at: string | null;
  signed_out_at: string | null;
  summary: string;
  blockers: string;
  plan_tomorrow: string;
  mood: string;
  /** Who the writer said can clear their blocker, if anyone. */
  blocker_owner_id?: number | null;
  blocker_owner_name?: string;
  blocker_resolved_at?: string | null;
}

/** A teammate by name, for pickers anyone may use. */
export interface PersonName {
  id: number;
  name: string;
  role: Role;
}

/** A row on the manager's board — everyone, including people who never
 *  signed in, because "who has not started" is the question it answers. */
export interface TeamDay {
  user_id: number;
  name: string;
  role: Role;
  signed_in_at: string | null;
  signed_out_at: string | null;
  summary: string;
  blockers: string;
  plan_tomorrow: string;
  mood: string;
}

export interface WorkStage {
  key: string;
  label: string;
  colour: string;
}

export interface Project {
  id: number;
  name: string;
  detail: string;
  status: "active" | "archived";
  colour: string;
  owner_id: number | null;
  owner_name: string | null;
  due_date: string | null;
  created_at: string;
  counts: Record<string, number>;
  total: number;
  done: number;
  progress: number;
}

export interface WorkTask {
  id: number;
  project_id: number | null;
  project: string | null;
  colour: string;
  title: string;
  detail: string;
  stage: string;
  priority: "low" | "normal" | "high";
  assigned_to: number | null;
  assignee: string | null;
  due_date: string | null;
  /** "14:30", or blank for any time that day. */
  due_time?: string;
  /** Why it is stuck. Carried with the move, not typed in afterwards. */
  blocker: string;
  blocked_at: string | null;
  done_at: string | null;
  position: number;
  created_at: string;
  updated_at: string;
}

/** The manager's one-screen answer to "what moved, and what is stuck". */
export interface WorkOverview {
  date: string;
  /** The server's today, so the date picker cannot step into the future. */
  today?: string;
  blocked: WorkTask[];
  overdue: WorkTask[];
  team: {
    user_id: number;
    name: string;
    role?: Role;
    last_login_at?: string | null;
    /** First time they opened the CRM on the chosen day. */
    first_login_at?: string | null;
    logins?: number;
    /** Notes, stage moves, emails and the like on leads that day. */
    lead_actions?: number;
    open_tasks: number;
    blocked_tasks: number;
    done_tasks: number;
    signed_in_at: string | null;
    signed_out_at: string | null;
    reported: boolean;
    summary?: string;
    plan_tomorrow?: string;
    blockers: string;
  }[];
}

/** One person, as a manager sees them. */
export interface WorkMember {
  user: DashUser;
  open_leads: number;
  workdays: Workday[];
  logins: { at: string; ip: string; user_agent: string }[];
  activity: {
    id: number;
    lead_id: number;
    lead_name: string | null;
    type: string;
    from_value: string;
    to_value: string;
    created_at: string;
  }[];
  tasks: WorkTask[];
  now: string;
}

/* ---------------- Meta Conversions API ---------------- */

/**
 * One Meta dataset (what Events Manager used to call a pixel).
 *
 * There are many, not one: each ad account or campaign that needs its own
 * reporting gets a row, so adding next quarter's campaign never disturbs the
 * one already running.
 */
export interface MetaDataset {
  id: number;
  name: string;
  dataset_id: string;
  api_version: string;
  lead_event_source: string;
  status: "active" | "paused";
  /** Restrict to one campaign, or null for every campaign. */
  form_id: number | null;
  /** Restrict to one website, or null for every website. */
  site_id: number | null;
  /** Stage keys that trigger a send. Empty means every stage. */
  stages: string[];
  test_code: string;
  /** The token itself is never returned — only whether one is saved. */
  has_token: boolean;
  created_at: string;
  last_sent_at: string | null;
  last_error: string;
  counts: { pending: number; sent: number; failed: number; cancelled: number };
}

export interface MetaEvent {
  id: number;
  dataset: string | null;
  lead_id: number | null;
  /** The person behind the event. Phone and email are blank for authors. */
  lead?: {
    name: string;
    phone: string;
    email: string;
    company: string;
    stage: string;
    campaign: string;
    owner: string;
  } | null;
  event_name: string;
  event_time: number;
  status: "pending" | "sent" | "failed" | "cancelled";
  attempts: number;
  error: string;
  trace: string;
  created_at: string;
  sent_at: string | null;
}

/** The three ranks, with what each one actually means. */
export const ROLES: { key: Role; label: string; note: string }[] = [
  { key: "subadmin", label: "Sales rep", note: "Works their own leads only." },
  { key: "author", label: "Author", note: "Writes and publishes blog posts, and sees how they perform." },
  {
    key: "md",
    label: "MD",
    note: "Reads the executive report, traffic, campaigns and ads across everyone. Changes nothing.",
  },
  { key: "admin", label: "Admin", note: "The whole CRM, and can manage sales reps and authors." },
  {
    key: "it",
    label: "IT officer",
    note: "Everything a super admin can do, except change or remove a super admin.",
  },
  {
    key: "superadmin",
    label: "Super admin",
    note: "Everything, plus managing admins, websites and ad credentials.",
  },
];

export interface Pipeline {
  stages: Stage[];
  won_key: string;
  lost_key: string;
  /** Keys that still count as in play. */
  open: string[];
  /** Which campaign this pipeline belongs to, or null for the shared one. */
  form?: number | null;
  /** True when this campaign carries its own stages rather than the shared set. */
  custom?: boolean;
  /** The built-in stages, offered when building a pipeline from scratch. */
  defaults?: Stage[];
}

/**
 * Mirrors bsqf_default_stages() in the plugin. Used only when /stages cannot
 * be reached, so the board still draws columns instead of looking empty.
 */
export const DEFAULT_PIPELINE: Pipeline = {
  stages: [
    { key: "new", label: "New Inquiry / Lead", probability: 5, colour: "#64748b", type: "open" },
    { key: "contacted", label: "Contacted", probability: 10, colour: "#2f6f8f", type: "open" },
    { key: "qualification", label: "Qualification", probability: 15, colour: "#1665c1", type: "open" },
    { key: "tech_discussion", label: "Technical Discussion / Spec Confirmation", probability: 30, colour: "#0e7490", type: "open" },
    { key: "quotation_sent", label: "Quotation Sent", probability: 45, colour: "#4f46e5", type: "open" },
    { key: "negotiation", label: "Negotiation", probability: 60, colour: "#7c3aed", type: "open" },
    { key: "deposit", label: "Deposit / PO Received", probability: 80, colour: "#b45309", type: "open" },
    { key: "production", label: "Sourcing / Production in China", probability: 90, colour: "#c2410c", type: "open" },
    { key: "shipping", label: "Shipping", probability: 95, colour: "#9a3412", type: "open" },
    { key: "customs", label: "Customs Clearance (Nigeria)", probability: 97, colour: "#0f766e", type: "open" },
    { key: "delivery", label: "Delivery / Installation", probability: 99, colour: "#15803d", type: "open" },
    { key: "won", label: "Won (After-sales)", probability: 100, colour: "#3a7a12", type: "won" },
    { key: "lost", label: "Lost", probability: 0, colour: "#a83232", type: "lost" },
  ],
  won_key: "won",
  lost_key: "lost",
  open: [
    "new", "contacted", "qualification", "tech_discussion", "quotation_sent",
    "negotiation", "deposit", "production", "shipping", "customs", "delivery",
  ],
};

/** Convenience wrapper so pages ask questions instead of comparing strings. */
export function stageOf(pipeline: Pipeline, key: LeadStatus): Stage | undefined {
  return pipeline.stages.find((s) => s.key === key);
}

export function stageLabel(pipeline: Pipeline, key: LeadStatus): string {
  return stageOf(pipeline, key)?.label ?? key;
}

export function isClosed(pipeline: Pipeline, key: LeadStatus): boolean {
  const s = stageOf(pipeline, key);
  return s ? s.type !== "open" : false;
}

/**
 * Weighted count: each open lead counts for its stage's probability. With no
 * deal values yet this forecasts how many of the open leads should close, not
 * how much they are worth — the money arrives with the Deals object.
 */
export function weightedOpen(
  pipeline: Pipeline,
  byStatus: Partial<Record<string, number>>
): number {
  let total = 0;
  for (const s of pipeline.stages) {
    if (s.type !== "open") continue;
    total += (byStatus[s.key] ?? 0) * (s.probability / 100);
  }
  return Math.round(total * 10) / 10;
}

/**
 * What a sub-admin can individually be granted. An admin has every one of
 * these implicitly — the plugin never restricts an admin row by this list.
 */
export type Permission =
  | "send_email"
  | "send_whatsapp"
  | "add_leads"
  | "import_leads"
  | "delete_leads";

export const PERMISSIONS: { key: Permission; label: string; hint: string }[] = [
  { key: "send_email", label: "Send email to leads", hint: "Compose and send from a lead's page or in bulk" },
  { key: "send_whatsapp", label: "Message leads on WhatsApp", hint: "Reply in the shared WhatsApp inbox" },
  { key: "add_leads", label: "Add leads manually", hint: "Enter a lead by hand" },
  { key: "import_leads", label: "Import leads from a file", hint: "Upload a CSV or Excel sheet" },
  { key: "delete_leads", label: "Delete leads", hint: "Permanent, with no way to undo it — leave this off unless they need it" },
];

/**
 * Granted only when someone deliberately ticks it. Everything else is on by
 * default for a new sub-admin; deleting a lead destroys its notes and history
 * with no trash to recover from, so it starts off.
 */
export const DESTRUCTIVE_PERMISSIONS: Permission[] = ["delete_leads"];

export interface DashUser {
  id: number;
  email: string;
  name: string;
  role: Role;
  status: UserStatus;
  capacity: number;
  /** Accounts created before this existed carry every permission, not none. */
  permissions: Permission[];
  created_at: string;
  last_login_at: string | null;
}

export function hasPermission(user: DashUser | null, key: Permission): boolean {
  if (!user) return false;
  if (isAdminRole(user.role)) return true;
  if (user.role === "author") return false;
  return user.permissions.includes(key);
}

export interface Lead {
  id: number;
  created_at: string;
  updated_at: string;
  name: string;
  email: string;
  phone: string;
  /** Which business the person is from. Unlike the other identity fields this
   *  is editable in the CRM: it is usually learned on the call afterwards
   *  rather than typed into the form. */
  company: string;
  payload: string | null;
  source_url: string;
  status: LeadStatus;
  assigned_to: number | null;
  assigned_at: string | null;
  next_action_at: string | null;
  /**
   * When anything last happened on this lead — a status change, a note, an
   * email, a WhatsApp open. Null only for a lead written before the plugin
   * tracked it, which is why nothing treats null as "silent forever".
   */
  last_activity_at: string | null;
  /** Which website the enquiry came from. Null means this CRM's own site. */
  site_id: number | null;
  site_name: string | null;
  /** Only ever set while the lead sits in the Lost stage; cleared on reopen. */
  lost_reason: string;
}

/**
 * How long a lead has been quiet, in whole days, or null when it has never
 * had activity recorded. Counted against the server's clock rather than the
 * browser's, so a laptop with the wrong date cannot invent stale leads.
 */
export function daysQuiet(
  lastActivityAt: string | null,
  /** MySQL datetime from the list endpoint, or unix seconds from the lead endpoint. */
  serverNow: string | number
): number | null {
  if (!lastActivityAt) return null;
  const then = Date.parse(lastActivityAt.replace(" ", "T"));
  const now = typeof serverNow === "number" ? serverNow * 1000 : Date.parse(serverNow.replace(" ", "T"));
  if (isNaN(then) || isNaN(now)) return null;
  return Math.max(0, Math.floor((now - then) / 86400000));
}

export function isStale(
  lead: { last_activity_at: string | null; status: LeadStatus },
  serverNow: string | number,
  staleAfterDays: number
): boolean {
  // A closed lead going quiet is the desired outcome, not a problem. And a
  // threshold of zero means the whole feature is switched off.
  if (staleAfterDays <= 0) return false;
  if (lead.status === "won" || lead.status === "lost") return false;
  const quiet = daysQuiet(lead.last_activity_at, serverNow);
  return quiet !== null && quiet > staleAfterDays;
}

export interface LeadRow extends Lead {
  /** The business's own properties, keyed by property key. */
  props?: Record<string, string>;
  owner: string | null;
  /** Null for a lead from the website the CRM itself runs on. */
  site_id: number | null;
  site_name: string | null;
  /** Null when the campaign form has since been deleted — the lead survives it. */
  form_id: number | null;
  form_name: string | null;
  unsubscribed: boolean;
}

export interface LeadEmail {
  id: number;
  campaign_id: number;
  subject: string;
  status: "pending" | "sent" | "failed";
  error: string;
  sent_at: string | null;
  sent_by: string;
}

export type FormMode = "modal" | "inline" | "manual";

export interface Campaign {
  id: number;
  name: string;
  mode: FormMode;
  status: string;
  created_at: string;
  leads: number;
  won: number;
  conversion: number;
}

export interface CampaignDetail {
  id: number;
  name: string;
  mode: FormMode;
  status: string;
  fields: { key: string; label: string; type: string }[];
  byStatus: Partial<Record<LeadStatus, number>>;
  leads: number;
  won: number;
  conversion: number;
}

/** One answer as it was worded at submission time. */
export interface PayloadRow {
  k: string;
  label: string;
  value: string;
}

export interface Note {
  id: number;
  lead_id: number;
  author_id: number | null;
  author_name: string;
  body: string;
  created_at: string;
  /** Set once the author has changed it, so the card can say so. */
  updated_at: string | null;
  /** Unix seconds. Compare against the `now` on the same response, not the
   *  browser clock, which can be well out. The server re-checks on write. */
  editable_until: number;
}

/**
 * Sticky-note colours, assigned per author rather than at random so the same
 * person's notes always look the same and you can tell at a glance who wrote
 * what on a busy lead.
 */
export const NOTE_COLORS = ["butter", "mint", "sky", "rose", "lilac", "peach"] as const;

export function noteColor(note: Note): string {
  // Falls back to the name when a note predates author ids. A plain character
  // sum ignores order and collides readily on short names, so this mixes
  // position in — "peace" and "brandsquare" should not land on one colour.
  const seed =
    note.author_id ??
    Array.from(note.author_name).reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7);
  return NOTE_COLORS[Math.abs(seed) % NOTE_COLORS.length];
}

export interface Activity {
  id: number;
  lead_id: number;
  actor_id: number | null;
  actor_name: string;
  type: string;
  from_value: string;
  to_value: string;
  created_at: string;
}

/* ---------------- email marketing ---------------- */

export interface EmailBlocks {
  header_text: string;
  header_bg: string;
  header_color: string;
  body_html: string;
  body_bg: string;
  body_color: string;
  accent: string;
  cta_label: string;
  cta_url: string;
  footer_text: string;
  footer_bg: string;
  footer_color: string;
}

export interface EmailSettings {
  from_email: string;
  from_name: string;
  reply_to: string;
  smtp_enabled: number;
  smtp_host: string;
  smtp_port: number;
  smtp_secure: string;
  smtp_user: string;
  smtp_pass: string;
  batch_size: number;
  blocks_default: EmailBlocks;
}

export type EmailStatus = "draft" | "sending" | "sent" | "failed";

export interface EmailCampaignRow {
  id: number;
  subject: string;
  status: EmailStatus;
  total: number;
  sent: number;
  failed: number;
  created_by: string;
  created_at: string;
  finished_at: string | null;
  audience: string;
  form_id: number | null;
}

export interface EmailRecipient {
  id: number;
  lead_id: number | null;
  email: string;
  name: string;
  status: "pending" | "sent" | "failed";
  error: string;
  sent_at: string | null;
}

export interface EmailCampaignDetail extends EmailCampaignRow {
  blocks: EmailBlocks;
  started_at: string | null;
  byStatus: Partial<Record<string, number>>;
  recipients: EmailRecipient[];
}

export interface AudiencePreview {
  count: number;
  sample: { name: string; email: string }[];
}

/* ---------------- manual add / import ---------------- */

export interface LeadAnswer {
  label: string;
  value: string;
}

export interface BulkLeadRow {
  name?: string;
  email?: string;
  phone?: string;
  company?: string;
  answers?: LeadAnswer[];
  status?: LeadStatus;
  assigned_to?: number;
  /** True only for a manual single-add where the operator wants it left open. */
  unassigned?: boolean;
  note?: string;
  source?: string;
  props?: Record<string, string>;
}

export interface BulkImportResult {
  created: number;
  skipped: { row: number; reason: string }[];
  campaign_id: number | null;
  campaign_name: string | null;
}

/* ---------------- analytics ---------------- */

export interface AnalyticsTotals {
  views: number;
  visitors: number;
  sessions: number;
  conversions: number;
  /** Conversions as a percentage of pageviews. */
  rate: number;
  avg_seconds: number;
  avg_scroll: number;
}

export interface PageStat {
  /** Null for the website the CRM runs on. Pages are grouped per site, so two
   *  sites both having a "/" stay two rows rather than one meaningless one. */
  site_id: number | null;
  site: string;
  path: string;
  title: string;
  views: number;
  visitors: number;
  conversions: number;
  rate: number;
  avg_seconds: number;
  avg_scroll: number;
  bounce_rate: number;
}

export interface SourceStat {
  source: string;
  campaign: string;
  views: number;
  conversions: number;
  rate: number;
}

export interface DayStat {
  day: string;
  views: number;
  visitors: number;
  conversions: number;
}

/** One row of the website picker, with what that site had in the period. */
export interface SiteTraffic {
  /** "this" for the CRM's own website, otherwise the site id as a string. */
  key: string;
  id: number | null;
  name: string;
  url: string;
  views: number;
  visitors: number;
  conversions: number;
  last_seen: string | null;
}

export interface DeviceStat {
  device: string;
  views: number;
  conversions: number;
  rate: number;
  avg_seconds: number;
  avg_scroll: number;
  bounce_rate: number;
}

export interface Analytics {
  days: number;
  /** "hour" for the 24-hour view, where each point of `daily` is one hour. */
  bucket?: "hour" | "day";
  /** Which website these figures cover: "all", "this", or a site id. */
  site: string | number;
  /** Every website, whichever one is selected — the counts behind the picker. */
  sites: SiteTraffic[];
  totals: AnalyticsTotals;
  pages: PageStat[];
  sources: SourceStat[];
  daily: DayStat[];
  devices: DeviceStat[];
}

export interface Heatmap {
  path: string;
  days: number;
  site: string | number;
  site_name: string;
  /** The same page split by device — a layout can work on desktop and lose
   *  everyone on a phone, and one blended heatmap hides that. */
  devices: {
    device: string;
    visits: number;
    avg_scroll: number;
    avg_seconds: number;
    conversions: number;
  }[];
  points: { x: number; y: number; w: number }[];
  elements: { selector: string; label: string; clicks: number }[];
  /** Visits grouped by how far down they reached, in 10% bands. */
  depth: { band: number; visits: number }[];
}

/** Seconds as something readable at a glance — "1m 40s" beats "100". */
export function humanSeconds(s: number): string {
  if (s < 60) return s + "s";
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? m + "m " + r + "s" : m + "m";
}


/* ---------------- tasks and files ---------------- */

export interface Task {
  id: number;
  /** Zero when the task hangs off nothing in particular. */
  lead_id: number;
  org_id: number;
  deal_id: number;
  title: string;
  detail: string;
  priority: TaskPriority;
  due_at: string | null;
  /** Null while still outstanding. */
  done_at: string | null;
  assigned_to: number | null;
  assignee: string;
  assigned_by: number | null;
  assigned_by_name: string;
  created_by: number | null;
  created_by_name: string;
  created_at: string;
  lead_name: string;
  lead_company: string;
  org_name: string;
  deal_title: string;
}

export type TaskPriority = "low" | "normal" | "high";

export const TASK_PRIORITIES: { key: TaskPriority; label: string }[] = [
  { key: "low", label: "Low" },
  { key: "normal", label: "Normal" },
  { key: "high", label: "High" },
];

export const TASK_SCOPES: { key: string; label: string }[] = [
  { key: "open", label: "Open" },
  { key: "today", label: "Due today" },
  { key: "upcoming", label: "Upcoming" },
  { key: "overdue", label: "Overdue" },
  { key: "done", label: "Completed" },
  { key: "all", label: "All" },
];

export interface TaskCounts {
  open: number;
  overdue: number;
  today: number;
  upcoming: number;
  done: number;
}

/**
 * Where a company file belongs on the record.
 *
 * Three folders because the three things get asked for by different people at
 * different moments: branding for a paper, a person's details for a call, and
 * paperwork before a deal is signed. Anything that is none of those stays a
 * plain document.
 */
export type OrgFileCategory = "profile" | "contact" | "verification" | "document";

export const ORG_FILE_CATEGORIES: { key: OrgFileCategory; label: string; note: string }[] = [
  { key: "profile", label: "Company profile", note: "Logo, letterhead, brochure, anything that describes the company." },
  { key: "contact", label: "Contact person profile", note: "The signature, ID or business card of the person you deal with." },
  { key: "verification", label: "Verification documents", note: "Registration, KYC, tax identification — checked before a deal is signed." },
  { key: "document", label: "Other files", note: "Agreements, price lists, anything else that belongs to the company." },
];

export interface LeadFile {
  id: number;
  name: string;
  url: string;
  mime: string;
  /** Which folder of the company record a file belongs in. Absent on an older plugin. */
  category?: OrgFileCategory;
  size_bytes: number;
  uploaded_by_name: string;
  created_at: string;
}

/* ---------------- WhatsApp ---------------- */

/**
 * One phone number's conversation. A shared inbox, deliberately not scoped
 * to whoever owns the matching lead — the business has one WhatsApp number,
 * so anyone with permission to send can pick up any thread, the same way a
 * real shared inbox works.
 */
export interface WaConversation {
  id: number;
  phone: string;
  contact_name: string;
  /** The lead's name where one is linked, otherwise the saved contact name,
   *  otherwise the phone number — always something to show, never blank. */
  display_name: string;
  lead_id: number | null;
  /** Who the linked lead is assigned to, if any — null with a lead_id set
   *  means the lead itself is unassigned, not that this field is missing. */
  assigned_to: number | null;
  assigned_name: string | null;
  last_message_at: string | null;
  last_message_preview: string;
  last_direction: "in" | "out" | "";
  unread_count: number;
  /** They wrote in and nobody here has ever replied — a first contact. */
  is_new?: boolean;
  replied_at?: string | null;
}

export type WaMessageStatus = "sending" | "sent" | "delivered" | "read" | "failed";

export interface WaMessage {
  id: number;
  wamid: string | null;
  direction: "in" | "out";
  type: string;
  body: string | null;
  has_media: boolean;
  media_mime: string | null;
  media_filename: string | null;
  context_wamid: string | null;
  status: WaMessageStatus;
  error_message: string;
  actor_name: string;
  created_at: string;
  /** Set on a sent template: what the customer saw besides the body. */
  template?: {
    template?: string;
    header_type?: string;
    header_text?: string;
    header_image_url?: string;
    footer?: string;
    buttons?: string[];
  } | null;
  /** Set once someone corrects a typo in a sent message. Editing only ever
   *  changes this CRM's own record — WhatsApp has no way to change a message
   *  already delivered, so the customer's phone still shows what was sent. */
  edited_at?: string | null;
  edited_by_name?: string;
  /** A tombstone: the row is kept (so the thread's shape holds) but its
   *  content is gone, body and media alike — deleting genuinely removes the
   *  file this site was holding, it is not a hidden flag the browser must
   *  honour. */
  deleted?: boolean;
  deleted_at?: string | null;
  deleted_by_name?: string;
}

export interface WaThread {
  conversation: WaConversation;
  lead: {
    id: number;
    name: string;
    email: string;
    status: string;
    assigned_to: number | null;
    assigned_name: string | null;
  } | null;
  messages: WaMessage[];
}

/* ---- files in a conversation ---- */

export type WaMediaKind = "image" | "video" | "audio" | "document";

/**
 * What WhatsApp carries, and how large, with Meta's own ceilings.
 *
 * Checked here so an oversized file is refused before anybody waits for it to
 * upload, and checked again in the plugin because the browser is not the gate.
 * Documents are capped below WhatsApp's own 100 MB: nothing near that survives
 * the hop through the dashboard, and a limit that works beats one that reads
 * well and fails at the end.
 */
export const WA_MEDIA: Record<WaMediaKind, { label: string; mimes: string[]; maxMb: number }> = {
  image: { label: "photo", mimes: ["image/jpeg", "image/png"], maxMb: 5 },
  video: { label: "video", mimes: ["video/mp4", "video/3gpp"], maxMb: 16 },
  audio: {
    label: "voice note",
    mimes: ["audio/ogg", "audio/mpeg", "audio/mp4", "audio/aac", "audio/amr", "audio/webm"],
    maxMb: 16,
  },
  document: {
    label: "document",
    mimes: [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-powerpoint",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "text/plain",
      "text/csv",
    ],
    maxMb: 20,
  },
};

/** Windows in particular hands over an empty type for plenty of files, so the
 *  extension is the fallback rather than an outright refusal. */
const WA_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  mp4: "video/mp4",
  "3gp": "video/3gpp",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/ogg",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  amr: "audio/amr",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  csv: "text/csv",
};

/** What this file would be sent as, or null if WhatsApp will not carry it. */
export function waMediaKind(file: { type?: string; name?: string }): WaMediaKind | null {
  const declared = (file.type ?? "").split(";")[0].trim().toLowerCase();
  const ext = (file.name ?? "").split(".").pop()?.toLowerCase() ?? "";
  const mime = declared || WA_BY_EXTENSION[ext] || "";

  for (const [kind, spec] of Object.entries(WA_MEDIA)) {
    if (spec.mimes.includes(mime)) return kind as WaMediaKind;
  }
  // A type the browser named but WhatsApp does not take; the extension may
  // still tell the truth (an .mp4 served as application/octet-stream).
  const byExt = WA_BY_EXTENSION[ext];
  if (byExt) {
    for (const [kind, spec] of Object.entries(WA_MEDIA)) {
      if (spec.mimes.includes(byExt)) return kind as WaMediaKind;
    }
  }
  return null;
}

/** The accept attribute for the attach button. */
export const WA_ACCEPT = [
  ...WA_MEDIA.image.mimes,
  ...WA_MEDIA.video.mimes,
  ...WA_MEDIA.document.mimes,
  ...WA_MEDIA.audio.mimes.filter((m) => m !== "audio/webm"),
  ".jpg,.jpeg,.png,.mp4,.3gp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.mp3,.m4a,.ogg",
].join(",");

/** Refuses a file with the reason in words, or returns null when it is fine. */
export function waMediaProblem(file: { type?: string; name?: string; size: number }): string | null {
  const kind = waMediaKind(file);
  if (!kind) {
    return "WhatsApp does not carry that kind of file. Photos, MP4 video, PDFs and Office documents all go through.";
  }
  const { label, maxMb } = WA_MEDIA[kind];
  if (file.size <= 0) {
    // Nearly always a cloud-storage placeholder rather than a real empty file:
    // OneDrive and Drive hand over a 0-byte stand-in until the file is opened.
    return "That file came through as 0 bytes. If it lives in OneDrive or Google Drive, open it once so it downloads, then try again.";
  }
  if (file.size > maxMb * 1024 * 1024) {
    return `WhatsApp takes a ${label} of at most ${maxMb} MB. That one is ${(file.size / 1048576).toFixed(1)} MB.`;
  }
  return null;
}

/** A size worth showing next to a file name. */
export function prettyBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / 1048576).toFixed(1)} MB`;
}

/* ---------------- quotations ---------------- */

import { currency } from "./currencies";


export type QuoteStatus = "draft" | "sent" | "accepted" | "declined";

export const QUOTE_STATUSES: { key: QuoteStatus; label: string; note: string }[] = [
  { key: "draft", label: "Draft", note: "Being written. The customer has not seen it." },
  { key: "sent", label: "Sent", note: "It has gone to the customer." },
  { key: "accepted", label: "Accepted", note: "They agreed to it." },
  { key: "declined", label: "Declined", note: "They said no, or it lapsed." },
];

/** The words that belong to one machine on a paper, kept with its line.
 *  Copied from the catalogue when the line is added, then editable here: the
 *  document keeps what it said on the day it was written. */
export interface MachineDetail {
  /** The catalogue's description, printed in its own section. */
  machine_description?: string;
  /** Who or what the machine is for, printed under the description. */
  suitable_for?: string;
  /** What comes with the machine, one delivery per line. */
  included?: string;
  /** Key specifications, one per line. */
  specs?: string;
  /** Link to the full machine breakdown document. */
  breakdown_url?: string;
  /** Link to the product video. */
  product_video_url?: string;
  /** Not printed: what the machine needs before it can be listed in the
   *  catalogue, so a hand-typed line can be filed there without retyping. */
  machine_model?: string;
  machine_category?: string;
  machine_image_url?: string;
}

export interface QuoteItem extends MachineDetail {
  id?: number;
  description: string;
  qty: number;
  unit_price: number;
  line_total: number;
  /** A line-level remark, printed in the pricing table's Notes column. */
  note?: string;
}

/**
 * A quotation as it was written and sent.
 *
 * The customer's details are copied onto it rather than read back from the
 * lead: a quotation is a document that went out on a date, and renaming the
 * lead afterwards must not change what was sent.
 */
export interface Quote {
  id: number;
  ref: string;
  lead_id: number | null;
  conversation_id: number | null;
  org_id: number | null;
  customer_name: string;
  customer_company: string;
  customer_email: string;
  customer_phone: string;
  currency: string;
  issued_on: string | null;
  valid_until: string | null;
  tax_percent: number;
  subtotal: number;
  tax_amount: number;
  total: number;
  status: QuoteStatus;
  status_label: string;
  /** The machine details section, when the rep wrote one. */
  details: string;
  /** Who or what the machine is for, as a sentence. */
  suitable_for: string;
  /** Key specifications, one per line. */
  specs: string;
  /** The important-notes box, one note per line. */
  notes: string;
  next_step: string;
  sent_at: string | null;
  created_by: number | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  items: QuoteItem[];
}

export interface QuoteCounts {
  all: number;
  draft: number;
  sent: number;
  accepted: number;
  declined: number;
}

/**
 * Money to read.
 *
 * The symbol is optional because a PDF drawn in a standard font has no naira
 * sign in it — there, the currency code is written out instead, which is what
 * a bank would do anyway. A currency with no Latin symbol reads as its code
 * everywhere, for the same reason: a code is never wrong, a broken glyph is.
 */
export function money(amount: number, currencyCode = "NGN", withSymbol = true): string {
  const figure = (Number.isFinite(amount) ? amount : 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const code = (currencyCode || "NGN").toUpperCase();
  const symbol = currency(code)?.symbol;
  return withSymbol && symbol ? `${symbol}${figure}` : `${code} ${figure}`;
}

/** What a rep typed, read as a number: "12,500,000" and "₦12.5m" alike come
 *  from a keyboard, not a form validator. */
export function readMoney(raw: string | number): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  const clean = String(raw).replace(/[^0-9.\-]/g, "");
  const value = Number.parseFloat(clean);
  return Number.isFinite(value) ? value : 0;
}

/** The arithmetic, for showing totals as they are typed. The plugin does its
 *  own before saving, and its answer is the one that is stored. */
export function quoteTotals(items: { qty: number; unit_price: number }[], taxPercent: number) {
  const subtotal = items.reduce((sum, i) => sum + (i.qty || 0) * (i.unit_price || 0), 0);
  const tax = subtotal * ((taxPercent || 0) / 100);
  return {
    subtotal: Math.round(subtotal * 100) / 100,
    tax_amount: Math.round(tax * 100) / 100,
    total: Math.round((subtotal + tax) * 100) / 100,
  };
}

/* ---------------- organisations ---------------- */

/**
 * A business the company sells to or partners with.
 *
 * Kept apart from leads on purpose: a lead is one person's enquiry, while an
 * organisation can send several people, buy in bulk and be invoiced under one
 * name for years. Its documents hang off this record.
 */
export type OrgType = "partner" | "bulk" | "both" | "other";
export type OrgStatus = "prospect" | "contacted" | "negotiating" | "partner" | "customer" | "dormant";

export const ORG_TYPES: { key: OrgType; label: string }[] = [
  { key: "partner", label: "Partner" },
  { key: "bulk", label: "Bulk buyer" },
  { key: "both", label: "Partner and bulk buyer" },
  { key: "other", label: "Other" },
];

export const ORG_STATUSES: { key: OrgStatus; label: string }[] = [
  { key: "prospect", label: "Prospect" },
  { key: "contacted", label: "Contacted" },
  { key: "negotiating", label: "Negotiating" },
  { key: "partner", label: "Partner" },
  { key: "customer", label: "Customer" },
  { key: "dormant", label: "Dormant" },
];

export interface Organization {
  id: number;
  ref: string;
  name: string;
  org_type: OrgType;
  /** The words typed for kind "other"; empty for the listed kinds. */
  org_type_other: string;
  org_type_label: string;
  sector: string;
  website: string;
  country: string;
  location: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  source: string;
  status: OrgStatus;
  status_label: string;
  notes: string;
  assigned_to: number | null;
  /** The assignee's name, resolved by the plugin. */
  owner: string;
  last_activity_at: string | null;
  created_by: number | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface OrgNote {
  id: number;
  body: string;
  author_id: number | null;
  author_name: string;
  created_at: string;
}

export interface OrgActivity {
  id: number;
  /** created, status, assigned, note, quotation, invoice, receipt, updated */
  type: string;
  value: string;
  actor_id: number | null;
  actor_name: string;
  created_at: string;
}

export interface OrgDocument {
  kind: "quotation" | "invoice" | "receipt";
  label: string;
  id: number;
  ref: string;
  amount: number;
  currency: string;
  status: string;
  date: string;
}

export interface OrganizationDetail extends Organization {
  notes_list: OrgNote[];
  activity: OrgActivity[];
  documents: OrgDocument[];
  /** Uploaded files — agreements, KYC packs, anything on paper. */
  files: LeadFile[];
}

export interface OrganizationCounts {
  all: number;
  [status: string]: number;
}

/* ---------------- deals ---------------- */

/**
 * Money being discussed with a customer. A deal is linked to an organisation
 * or a lead, not merged into them: the same buyer can have several deals, each
 * with its own value and close date, while the company record stays one.
 */
export interface Deal {
  id: number;
  ref: string;
  title: string;
  org_id: number | null;
  org_name: string;
  lead_id: number | null;
  lead_name: string;
  lead_company: string;
  stage: LeadStatus;
  stage_label: string;
  stage_type: "open" | "won" | "lost";
  stage_colour: string;
  probability: number;
  amount: number;
  currency: string;
  close_date: string | null;
  source: string;
  notes: string;
  lost_reason: string;
  closed_at: string | null;
  owner_id: number | null;
  owner: string;
  last_activity_at: string | null;
  created_by: number | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface DealNote {
  id: number;
  body: string;
  author_id: number | null;
  author_name: string;
  created_at: string;
}

export interface DealActivity {
  id: number;
  type: string;
  value: string;
  actor_id: number | null;
  actor_name: string;
  created_at: string;
}

export interface DealOrganization {
  id: number;
  ref: string;
  name: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  location: string;
}

export interface DealLead {
  id: number;
  name: string;
  company: string;
  email: string;
  phone: string;
  status: string;
}

export interface DealDetail extends Deal {
  notes_list: DealNote[];
  activity: DealActivity[];
  organization: DealOrganization | null;
  lead: DealLead | null;
  documents: OrgDocument[];
  tasks: Task[];
}

export interface DealList {
  deals: Deal[];
  stages: Stage[];
  counts: Record<string, number>;
  values: Record<string, number>;
  open_value: number;
}

export interface DealInput {
  title: string;
  org_id: number | null;
  lead_id: number | null;
  stage: string;
  amount: number;
  currency: string;
  close_date: string;
  source: string;
  notes: string;
  owner_id: number | null;
}

/* ---------------- global tasks ---------------- */

export interface TaskList {
  tasks: Task[];
  counts: TaskCounts;
  scope: string;
}

/* ---------------- invoices ---------------- */

export type InvoiceStatus = "draft" | "sent" | "accepted" | "part_paid" | "paid" | "cancelled";

export const INVOICE_STATUSES: { key: InvoiceStatus; label: string; note: string }[] = [
  { key: "draft", label: "Draft", note: "Being written. Nobody has seen it." },
  { key: "sent", label: "Sent", note: "The proforma invoice has gone to the customer." },
  { key: "accepted", label: "Accepted", note: "They agreed to the terms." },
  { key: "part_paid", label: "Part paid", note: "Some of the money has come in." },
  { key: "paid", label: "Paid", note: "Receipts cover the whole invoice." },
  { key: "cancelled", label: "Cancelled", note: "Withdrawn; it no longer counts." },
];

export interface InvoiceItem extends MachineDetail {
  id?: number;
  description: string;
  qty: number;
  unit_price: number;
  line_total: number;
}

export interface InvoiceReceipt {
  id: number;
  receipt_no: string;
  amount_received: number;
  currency: string;
  receipt_date: string | null;
  payment_method: string;
}

/**
 * A proforma invoice.
 *
 * The bank details and payment terms are copied onto it when it is written,
 * so an invoice keeps saying what it said when it went out even after the
 * company's settings change.
 */
export interface Invoice {
  id: number;
  invoice_no: string;
  ref: string;
  quote_id: number | null;
  org_id: number | null;
  org_name: string;
  lead_id: number | null;
  customer_name: string;
  customer_company: string;
  customer_location: string;
  customer_email: string;
  customer_phone: string;
  currency: string;
  issued_on: string | null;
  valid_until: string | null;
  tax_percent: number;
  subtotal: number;
  tax_amount: number;
  total: number;
  bank_name: string;
  bank_account_name: string;
  bank_account_number: string;
  bank_swift: string;
  bank_currency: string;
  payment_terms: string;
  notes: string;
  next_step: string;
  status: InvoiceStatus;
  status_label: string;
  sent_at: string | null;
  created_by: number | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  items: InvoiceItem[];
  /** Detail only. */
  paid_total?: number;
  balance?: number;
  receipts?: InvoiceReceipt[];
}

export interface InvoiceCounts {
  all: number;
  [status: string]: number;
}

/* ---------------- receipts ---------------- */

export interface ReceiptItem extends MachineDetail {
  id?: number;
  description: string;
  qty: number;
  line_total: number;
}

/**
 * What was actually received against an invoice.
 *
 * Separate from the invoice because it is a different claim: the invoice asks
 * for money, the receipt confirms it arrived. Several part payments can sit
 * against one invoice, and their sum is what moves the invoice to paid.
 */
export interface Receipt {
  id: number;
  receipt_no: string;
  ref: string;
  invoice_id: number | null;
  invoice_no: string;
  org_id: number | null;
  org_name: string;
  lead_id: number | null;
  customer_name: string;
  customer_company: string;
  customer_email: string;
  customer_phone: string;
  currency: string;
  receipt_date: string | null;
  payment_date: string | null;
  amount_received: number;
  share_percent: number;
  order_total: number;
  balance: number;
  payment_method: string;
  payment_reference: string;
  summary: string;
  terms: string;
  notes: string;
  created_by: number | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  items: ReceiptItem[];
}

/* ---------------- catalogue ---------------- */

export interface CatalogueItem {
  id: number;
  name: string;
  model: string;
  category: string;
  description: string;
  /** Who or what this machine is for, as written in the catalogue. */
  suitable_for?: string;
  /** What comes with the machine, one delivery per line. */
  included?: string;
  specs: string;
  /** Link to the full machine breakdown document. */
  breakdown_url?: string;
  /** Link to the product video. */
  product_video_url?: string;
  price: number;
  currency: string;
  image_url: string;
  active: boolean;
  position: number;
  created_at: string;
  updated_at: string;
}

/**
 * A catalogue model field can hold a whole paragraph. A paper only has room
 * for the identifier beside the price, so take the code (BB-N70-21, GD-60B)
 * and the word that goes with it ( "+ Elevator" ), not the sales copy.
 */
export function shortModel(raw: string): string {
  const text = (raw || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  const code = text.match(/\b[A-Z][A-Z0-9]*-[A-Z0-9-]+\b/) || text.match(/\b[A-Z0-9]+-\d+[A-Z0-9-]*\b/);
  if (!code || code.index === undefined) {
    return text.length > 48 ? `${text.slice(0, 47).trimEnd()}…` : text;
  }
  const rest = text.slice(code.index + code[0].length).trim();
  const companion = rest.match(/^\+\s*([A-Za-z][A-Za-z0-9]*)/);
  return companion ? `${code[0]} + ${companion[1]}` : code[0];
}

/**
 * Older documents put the name, model, description and specs into one line
 * description. Read those apart again so the table can be cleaned up without
 * losing the words: they move into the machine-details section instead.
 */
export function splitDocumentLineDescription(raw: string): { name: string; model: string; detail: string } {
  const lines = (raw || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (!lines.length) return { name: "", model: "", detail: "" };
  const name = lines[0];
  let model = "";
  let start = 1;
  if (/^model\b/i.test(lines[1] || "")) {
    model = shortModel(lines[1].replace(/^model\s*(number)?\s*[:\-]?\s*/i, ""));
    start = 2;
  }
  return { name, model, detail: lines.slice(start).join("\n").trim() };
}

/** One line, with the table text separated from the section text. Used when
 *  writing a paper and when opening an old one for editing. */
export function cleanDocumentLine<T extends { description: string; machine_description?: string; suitable_for?: string }>(
  item: T
): T {
  const parts = splitDocumentLineDescription(item.description || "");
  if (!parts.detail && (item.machine_description || item.suitable_for)) return item;
  return {
    ...item,
    description: [parts.name, parts.model ? `Model: ${parts.model}` : ""].filter(Boolean).join("\n"),
    machine_description: item.machine_description || parts.detail,
  };
}

/**
 * An editable document snapshot.
 *
 * The catalogue keeps its price in the currency the machine is sold in. When
 * the document is written in another one, `convertedPrice` is that price at
 * today's market rate; without it the line is left blank rather than guessed.
 */
export function catalogueDocumentLine(
  item: CatalogueItem,
  documentCurrency: string,
  convertedPrice?: number | null
) {
  const sourceCurrency = item.currency.trim().toUpperCase();
  const currencyMatches = !!sourceCurrency && sourceCurrency === documentCurrency.trim().toUpperCase();
  const price = currencyMatches
    ? Number.isFinite(item.price)
      ? String(item.price)
      : ""
    : typeof convertedPrice === "number" && Number.isFinite(convertedPrice) && convertedPrice > 0
      ? String(convertedPrice)
      : "";

  return {
    // The pricing table carries only the machine and its model. The catalogue's
    // description and suitable-for go into their own section further down the
    // paper, so a line beside a figure never becomes a paragraph of prose.
    description: [item.name, item.model ? `Model: ${shortModel(item.model)}` : ""]
      .filter((part) => part.trim())
      .join("\n"),
    machine_description: (item.description || "").trim(),
    suitable_for: (item.suitable_for || "").trim(),
    included: (item.included || "").trim(),
    specs: (item.specs || "").trim(),
    breakdown_url: (item.breakdown_url || "").trim(),
    product_video_url: (item.product_video_url || "").trim(),
    // Kept for the line's catalogue entry, not for the paper.
    machine_model: shortModel(item.model || ""),
    machine_category: (item.category || "").trim(),
    machine_image_url: (item.image_url || "").trim(),
    qty: "1",
    price,
    currencyMatches,
  };
}

/* ---------------- document settings ---------------- */

/** Who the papers are from. The settings' business fields, without the
 *  financial defaults that belong to a particular document. */
export interface Brand {
  name: string;
  tagline?: string;
  website?: string;
  email?: string;
  signatory_name?: string;
  signatory_title?: string;
}

/**
 * The letterhead and boilerplate behind every document.
 *
 * One place to change the company's address, bank details, signatory and the
 * terms each kind of paper carries. Documents already written keep their own
 * copy of the parts that matter to them.
 */
export interface DocSettings {
  company_name: string;
  tagline: string;
  website: string;
  email: string;
  signatory_name: string;
  signatory_title: string;
  bank_name: string;
  bank_account_name: string;
  bank_account_number: string;
  bank_swift: string;
  bank_currency: string;
  default_currency: string;
  default_valid_days: number;
  default_tax_percent: number;
  default_receipt_share: number;
  payment_terms: string;
  invoice_notes: string;
  invoice_next_step: string;
  quote_description: string;
  quote_suitable_for: string;
  quote_specs: string;
  quote_notes: string;
  quote_next_step: string;
  receipt_terms: string;
}

/** The letterhead half of the settings, for the PDF renderer. */
export function brandFrom(settings: DocSettings): Brand {
  return {
    name: settings.company_name,
    tagline: settings.tagline,
    website: settings.website,
    email: settings.email,
    signatory_name: settings.signatory_name,
    signatory_title: settings.signatory_title,
  };
}

/** The lines of a document, as the papers write them: quantity and money. */
export function docTotals(items: { line_total: number }[], taxPercent: number) {
  const subtotal = items.reduce((sum, i) => sum + (i.line_total || 0), 0);
  const tax = subtotal * ((taxPercent || 0) / 100);
  return {
    subtotal: Math.round(subtotal * 100) / 100,
    tax_amount: Math.round(tax * 100) / 100,
    total: Math.round((subtotal + tax) * 100) / 100,
  };
}

/* ---- WhatsApp message templates ---- */

export type WaButton =
  | { type: "quick_reply"; text: string }
  | { type: "url"; text: string; url: string }
  | { type: "phone"; text: string; phone: string };

export type WaHeaderType = "none" | "text" | "image";

export interface WaTemplate {
  id: number;
  /** Meta's identifier, made from the label: "Quote follow-up" → quote_follow_up. */
  name: string;
  label: string;
  language: string;
  category: string;
  header_type: WaHeaderType;
  header_text: string;
  header_image_url: string;
  body: string;
  footer: string;
  buttons: WaButton[];
  variables: { key: string; example: string }[];
  /** Meta's verdict: PENDING, APPROVED, REJECTED, PAUSED or DISABLED. */
  status: string;
  rejected_reason: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface WaTemplateInput {
  label: string;
  language: string;
  category: string;
  header_type: WaHeaderType;
  header_text: string;
  header_image_url: string;
  body: string;
  footer: string;
  buttons: WaButton[];
  /** An example for every field the CRM cannot fill from a lead. */
  examples: Record<string, string>;
}

/** Fields that fill themselves from the lead a template is sent to. */
export const WA_LEAD_FIELDS: { key: string; label: string; sample: string }[] = [
  { key: "first_name", label: "First name", sample: "Amina" },
  { key: "name", label: "Full name", sample: "Amina Bello" },
  { key: "company", label: "Company", sample: "Kano Agro Ltd" },
  { key: "email", label: "Email", sample: "amina@example.com" },
  { key: "phone", label: "Phone", sample: "+234 803 000 0000" },
];

export const WA_TEMPLATE_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "en_US", label: "English (US)" },
  { code: "en_GB", label: "English (UK)" },
  { code: "fr", label: "French" },
  { code: "ar", label: "Arabic" },
  { code: "pt_BR", label: "Portuguese (Brazil)" },
  { code: "es", label: "Spanish" },
];

/** The {{fields}} in a body, each once, in the order they first appear. */
export function waTemplateFields(body: string): string[] {
  const seen: string[] = [];
  for (const m of body.matchAll(/\{\{\s*([a-z][a-z0-9_]{0,30})\s*\}\}/g)) {
    if (!seen.includes(m[1])) seen.push(m[1]);
  }
  return seen;
}

/**
 * A short fingerprint of what the inbox is showing: every conversation's last
 * message and unread count, plus the open thread's messages and their ticks.
 * The page renders one and the pulse route computes one the same way, so the
 * browser only reloads the inbox when the two stop matching.
 */
export function waSignature(conversations: WaConversation[], messages?: WaMessage[] | null): string {
  let s = conversations.map((c) => `${c.id}:${c.last_message_at ?? ""}:${c.unread_count}`).join("|");
  if (messages) s += "#" + messages.map((m) => `${m.id}:${m.status}`).join("|");
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${s.length}.${(h >>> 0).toString(36)}`;
}

export interface WaSettings {
  phone_number_id: string;
  waba_id: string;
  display_phone: string;
  verify_token: string;
  has_access_token: boolean;
  has_app_secret: boolean;
  internal: boolean;
  external_number: string;
  external_greeting: string;
  configured: boolean;
  webhook_url: string;
}

/**
 * A saved rendering of a page, used as the backdrop to its heatmap.
 *
 * `exact` is false when nothing was captured for the screen shape asked for
 * and another one is being shown instead — the clicks are then in a different
 * layout from the picture, which the screen has to say out loud rather than
 * quietly mislead.
 */
export interface PageSnapshot {
  found: boolean;
  device: string;
  exact: boolean;
  width: number;
  height: number;
  captured_at: string | null;
  html: string;
}

/* ---------------- saved views, templates, duplicates ---------------- */

/**
 * A named set of list filters. The query is stored as the querystring the
 * leads page already understands, so saving a view is just remembering the
 * URL someone arrived at — no second filter language to keep in step.
 */
export interface SavedView {
  id: number;
  name: string;
  query: string;
  /** Which list the filters belong to: leads, deals or tasks. */
  scope?: "leads" | "deals" | "tasks";
}

export type TemplateChannel = "note" | "email" | "whatsapp";

export interface MessageTemplate {
  id: number;
  name: string;
  channel: TemplateChannel;
  subject: string;
  body: string;
}

/** An existing lead that looks like the one being added. */
export interface DuplicateMatch {
  id: number;
  name: string;
  email: string;
  phone: string;
  status: LeadStatus;
  created_at: string;
}

/**
 * Fills the placeholders a template may use. Anything unrecognised is left
 * alone rather than blanked, so a stray brace in someone's copy survives.
 */
export function fillTemplate(
  body: string,
  vars: { name?: string; email?: string; phone?: string; company?: string; first_name?: string; your_name?: string }
): string {
  const all = { ...vars, first_name: vars.first_name || (vars.name ?? "").trim().split(/\s+/)[0] };
  return body.replace(/\{\{\s*(first_name|name|email|phone|company|your_name)\s*\}\}/gi, (whole, key: string) => {
    const v = all[key.toLowerCase() as keyof typeof all];
    return v ? v : whole;
  });
}

/** File sizes people can read — "1.4 MB" rather than 1468006. */
export function humanSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
  return (bytes / 1024 / 1024).toFixed(1) + " MB";
}

/** A lead's saved answers, which are stored as a JSON string. */
export function parsePayload(raw: string | null): PayloadRow[] {
  if (!raw) return [];
  try {
    const p = JSON.parse(raw);
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

/** Why WhatsApp messages are or are not reaching the CRM. */
export interface WaDiagnostics {
  subscription: {
    checked: boolean;
    subscribed: boolean;
    apps: { id: string; name: string; ours?: boolean }[];
    error: string;
    /** The app the saved token belongs to — the one that must be subscribed.
     *  Null when Meta would not say, in which case "subscribed" is a guess. */
    our_app?: { id: string; name: string } | null;
  };
  log: { at: string; kind: "message" | "handshake"; ok: boolean; detail: string }[];
}

/* ---------------- lead properties ---------------- */

export type LeadPropertyType =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "select"
  | "email"
  | "phone"
  | "url";

/** A field the business defines for its own leads — Role, State, Budget. */
export interface LeadProperty {
  key: string;
  label: string;
  type: LeadPropertyType;
  /** The choices, for a dropdown. */
  options: string[];
  /** Shown as a column on the leads list. */
  in_list: boolean;
}

export const LEAD_PROPERTY_TYPES: { key: LeadPropertyType; label: string }[] = [
  { key: "text", label: "Short text" },
  { key: "textarea", label: "Long text" },
  { key: "select", label: "Dropdown" },
  { key: "number", label: "Number" },
  { key: "date", label: "Date" },
  { key: "phone", label: "Phone" },
  { key: "email", label: "Email" },
  { key: "url", label: "Web address" },
];

/* ---------------- response templates and FAQs ---------------- */

export type KbKind = "response" | "faq";

export interface KbItem {
  id: number;
  kind: KbKind;
  section: string;
  title: string;
  body: string;
  sort_order: number;
  updated_by_name: string;
  updated_at: string;
}

/**
 * Fills the square-bracket blanks a response template is written with.
 * Anything not given stays as written, so an unfilled [Machine Name] is still
 * visible in the text rather than silently vanishing.
 */
export function fillResponse(
  body: string,
  vals: { name?: string; yourName?: string; machine?: string }
): string {
  let out = body;
  if (vals.name?.trim()) out = out.replace(/\[Name\]/g, vals.name.trim());
  if (vals.yourName?.trim()) out = out.replace(/\[Your Name\]/g, vals.yourName.trim());
  if (vals.machine?.trim()) out = out.replace(/\[Machine Name\]/g, vals.machine.trim());
  return out;
}

/** Sections in the order they first appear, each with its items. */
export function groupBySection<T extends { section: string }>(
  items: T[]
): { section: string; items: T[] }[] {
  const out: { section: string; items: T[] }[] = [];
  for (const it of items) {
    let g = out.find((x) => x.section === it.section);
    if (!g) {
      g = { section: it.section, items: [] };
      out.push(g);
    }
    g.items.push(it);
  }
  return out;
}

/* ---------------- blog ---------------- */

export type BlogStatus = "publish" | "draft" | "future" | "pending" | "private";

export const BLOG_STATUS_LABEL: Record<string, string> = {
  publish: "Published",
  draft: "Draft",
  future: "Scheduled",
  pending: "Pending review",
  private: "Private",
};

export interface BlogPostSummary {
  id: number;
  title: string;
  status: BlogStatus;
  date: string;
  modified: string;
  slug: string;
  link: string;
  author_name: string;
  categories: { id: number; name: string }[];
  featured_url: string;
  focus_keyword: string;
  seo_score: number;
  views: number | null;
}

export interface BlogPost extends BlogPostSummary {
  content: string;
  excerpt: string;
  category_ids: number[];
  tags: string[];
  featured_id: number;
  seo_title: string;
  meta_description: string;
  used_keywords: string[];
}

export interface BlogCategory {
  id: number;
  name: string;
  slug: string;
  parent: number;
  count: number;
  description: string;
}

export interface BlogPostInput {
  title: string;
  content: string;
  excerpt: string;
  slug: string;
  status: "draft" | "publish" | "future" | "pending";
  date: string;
  category_ids: number[];
  tags: string[];
  featured_id: number;
  focus_keyword: string;
  seo_title: string;
  meta_description: string;
  seo_score: number;
}

export interface BlogTotals {
  views: number;
  visitors: number;
  avg_seconds: number;
  avg_scroll: number;
  leads: number;
}

export type BlogPostStats = BlogPostSummary & {
  views: number;
  visitors: number;
  avg_seconds: number;
  avg_scroll: number;
  leads: number;
};

export interface BlogAnalytics {
  days: number;
  totals: BlogTotals & { posts: number };
  series: { date: string; views: number; visitors: number }[];
  posts: BlogPostStats[];
}

export interface BlogPostAnalytics {
  post: BlogPostSummary;
  days: number;
  totals: BlogTotals & { all_time_views: number };
  series: { date: string; views: number; visitors: number }[];
  sources: { label: string; views: number }[];
  devices: { label: string; views: number }[];
  leads: { id: number; name: string; email: string; created_at: string }[];
}

/* ---------------- executive report ---------------- */

export interface ExecPeriod {
  new_leads: number;
  won: number;
  lost: number;
  win_rate: number;
  visitors: number;
  views: number;
  wa_in: number;
  wa_out: number;
  emails: number;
  meta_sent: number;
  meta_failed: number;
  actions: number;
  notes: number;
  tasks_done: number;
}

export interface ExecPerson {
  user_id: number;
  name: string;
  role: Role;
  last_login_at: string | null;
  days_signed_in: number;
  reports: number;
  avg_sign_in: string | null;
  today_in: string | null;
  today_out: string | null;
  open_leads: number;
  overdue_followups: number;
  new_leads: number;
  actions: number;
  stage_moves: number;
  won: number;
  notes: number;
  wa_sent: number;
  tasks_done: number;
  tasks_open: number;
  tasks_overdue: number;
  last_report: Workday | null;
}

export interface ExecActivity {
  id: number;
  lead_id: number;
  lead_name: string;
  actor_id: number;
  actor_name: string;
  type: string;
  from_value: string;
  to_value: string;
  created_at: string;
}

/** Everything the MD's report shows, from one request. */
export interface ExecutiveReport {
  days: number;
  bucket: "hour" | "day";
  since: string;
  now: string;
  current: ExecPeriod;
  previous: ExecPeriod;
  snapshot: {
    open_leads: number;
    unassigned: number;
    overdue_followups: number;
    overdue_tasks: number;
    blocked_tasks: number;
    open_blockers: number;
    signed_in_today: number;
    team_size: number;
  };
  series: { day: string; leads: number; won: number; visitors: number; wa_in: number; actions: number }[];
  stages: { key: string; label: string; type: string; count: number }[];
  campaigns: { name: string; leads: number; won: number }[];
  sources: { source: string; visitors: number; conversions: number }[];
  team: ExecPerson[];
  reports: Workday[];
  activity: ExecActivity[];
}

/* ---------------- meetings ---------------- */

/** A meeting held on Google Meet and organised in the CRM. */
export interface Meeting {
  id: number;
  title: string;
  agenda: string;
  /** Site-local "Y-m-d H:i:s". */
  start_at: string;
  end_at: string;
  duration_min: number;
  meet_url: string;
  status: "scheduled" | "cancelled";
  /** On the connected Google account's calendar (Google sent the invites). */
  on_google?: boolean;
  created_by: number;
  organizer_name: string;
  people: { id: number; name: string; role: Role }[];
  /** Minutes until it starts, by the server's clock; negative once running. */
  starts_in_min: number;
  is_organizer: boolean;
  can_edit: boolean;
  /** An invite this person has not looked at yet. */
  unseen: boolean;
  reminded_at: string | null;
}

/** Google Calendar's own "add event" link, for people who want it there too. */
export function googleCalendarLink(m: Pick<Meeting, "title" | "agenda" | "start_at" | "end_at" | "meet_url">) {
  // The times are the site's (Lagos, UTC+1); Google wants UTC.
  const utc = (s: string) => {
    const d = new Date(s.replace(" ", "T") + "+01:00");
    return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  };
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: m.title,
    dates: `${utc(m.start_at)}/${utc(m.end_at)}`,
    details: `${m.agenda ? m.agenda + "\n\n" : ""}Join: ${m.meet_url}`,
    location: m.meet_url,
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}

/** The Google account meetings are held on. Secrets never come back to the browser. */
export interface GoogleSettings {
  client_id: string;
  has_secret: boolean;
  connected: boolean;
  account_email: string;
  connected_at: string;
  last_error: string;
  /** What Google actually let the CRM do, which can be less than it asked for. */
  scopes: string[];
  has_calendar: boolean;
  has_gmail: boolean;
  /** Upcoming meetings on the calendar of a previous account, which changes can no longer reach. */
  legacy_meetings: number;
}

/* ---------------- notifications and announcements ---------------- */

/** One line behind the bell. */
export interface AppNotification {
  id: number;
  kind: "meeting_invite" | "meeting_update" | "meeting_cancel" | "meeting_reminder" | "blocker" | "announcement" | string;
  title: string;
  body: string;
  /** A CRM path, e.g. "/meetings". */
  link: string;
  ref_id: number;
  created_at: string;
  read: boolean;
}

export interface Announcement {
  id: number;
  title: string;
  body: string;
  audience: "all" | "people";
  people: { id: number; name: string }[];
  publish_at: string;
  published_at: string | null;
  status: "scheduled" | "published" | "cancelled";
  send_email: boolean;
  created_by: number;
  author_name: string;
  can_edit: boolean;
}

/** What every open CRM tab asks for every half minute. */
export interface Pulse {
  unread: number;
  soon: Meeting[];
  invites: Meeting[];
  announcements: AppNotification[];
}

/* ---------------- machine requests ---------------- */

/** Where a request is in procurement's workflow. */
export const MR_STATUSES = [
  { key: "new", label: "New request", tone: "new" },
  { key: "sourcing", label: "Sourcing", tone: "assigned" },
  { key: "breakdown_pending", label: "Breakdown pending", tone: "contacted" },
  { key: "breakdown_ready", label: "Breakdown ready", tone: "qualified" },
  { key: "sent_to_sales", label: "Sent to sales", tone: "won" },
  { key: "completed", label: "Completed", tone: "won" },
] as const;

export const MR_BREAKDOWNS = [
  { key: "pending", label: "Pending" },
  { key: "in_progress", label: "In progress" },
  { key: "provided", label: "Provided" },
] as const;

/** A source as the plugin stores it: renameable, retireable, admin-owned. */
export interface MachineSource {
  key: string;
  label: string;
  archived?: boolean;
  /** How many requests already use it, so nothing in use is deleted. */
  used?: number;
}

/** Used only until the plugin answers with the saved list. */
export const MR_SOURCES = [
  { key: "whatsapp", label: "WhatsApp" },
  { key: "phone", label: "Phone call" },
  { key: "website", label: "Website form" },
  { key: "email", label: "Email" },
  { key: "instagram", label: "Instagram" },
  { key: "facebook", label: "Facebook" },
  { key: "referral", label: "Referral" },
  { key: "walk_in", label: "Walk-in" },
  { key: "other", label: "Other" },
] as const;

/** One machinery enquiry as procurement works it. Only the phone is ever required. */
export interface MachineRequest {
  id: number;
  /** MR-001 */
  ref: string;
  phone: string;
  name: string;
  company: string;
  email: string;
  country: string;
  source: string;
  source_label: string;
  machine: string;
  requirements: string;
  capacity: string;
  notes: string;
  status: string;
  status_label: string;
  breakdown_status: string;
  breakdown_label: string;
  breakdown_link: string;
  assigned_procurement: number | null;
  procurement_name: string;
  assigned_sales: number | null;
  sales_name: string;
  last_update: string;
  next_action: string;
  lead_id: number | null;
  request_date: string | null;
  created_by: number;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface MachineRequestEvent {
  id: number;
  actor_name: string;
  type: string;
  from_value: string;
  to_value: string;
  note: string;
  created_at: string;
}

/** How many requests sit in each view, for the counts beside the tabs. */
export type MachineRequestCounts = Record<string, number>;

/** "Not provided", said the same way everywhere a blank field shows. */
export function orBlank(v: string | null | undefined) {
  return v && v.trim() ? v : "Not provided";
}

/* ---------------- WhatsApp: in the CRM, or on the phone ---------------- */

/**
 * How WhatsApp is being worked, for everyone to see.
 *
 * Inside the CRM the inbox sends and receives. Once the number has moved to the
 * ordinary WhatsApp Business app, messages are written on a phone, and the
 * inbox becomes an archive of everything said before — read, searched and
 * downloaded, but no longer a place to reply from.
 */
export interface WaMode {
  internal: boolean;
  /** The business number as it was typed, for showing. */
  external_number: string;
  /** The same number the way WhatsApp's links want it: country code, digits only. */
  external_digits: string;
  external_greeting: string;
  configured: boolean;
}

/** What a message opened from a lead starts with, until someone writes their own. */
export const DEFAULT_WA_GREETING = "Hello {{first_name}}, this is {{your_name}} from Brandsquare.";

export interface WaBackupStatus {
  conversations: number;
  messages: number;
  media_total: number;
  /** Files with a copy on this site: safe whatever happens to the Meta account. */
  media_saved: number;
  /** Files still only on Meta, which keeps them for about a month. */
  media_pending: number;
  /** Files Meta says no longer exist. */
  media_failed: number;
  configured: boolean;
  zip: boolean;
  last_backup: { at: string; by: string; conversations: number; messages: number; files: number } | null;
}

export interface WaBackupBatch {
  saved: number;
  lost: number;
  /** Why it stopped early, in Meta's words, when it did. */
  stopped: string;
  remaining: number;
}

/* ---------------- the email inbox ---------------- */

export interface MailStatus {
  connected: boolean;
  /** The connected account has let the CRM into its mailbox. */
  has_gmail: boolean;
  /** The Google account connected now. */
  account: string;
  /** The account whose mail is held here: the same, unless a change is mid-way. */
  mail_account: string;
  /** Still working through the first import. */
  importing: boolean;
  imported: number;
  last_sync_at: string | null;
  last_error: string;
  threads: number;
}

export interface MailPerson {
  name: string;
  email: string;
}

export interface MailThread {
  id: number;
  subject: string;
  snippet: string;
  contact_name: string;
  contact_email: string;
  /** The lead's name when there is one, otherwise who it is with. */
  display_name: string;
  lead_id: number | null;
  assigned_name: string | null;
  message_count: number;
  unread_count: number;
  last_message_at: string | null;
  last_direction: "in" | "out" | "";
  /** Nobody here has ever replied — they wrote in and are still waiting. */
  is_new: boolean;
  replied_at: string | null;
}

export interface MailAttachment {
  id: number;
  filename: string;
  mime: string;
  size: number;
  inline: boolean;
}

export interface MailMessage {
  id: number;
  direction: "in" | "out";
  from_name: string;
  from_email: string;
  to: MailPerson[];
  cc: MailPerson[];
  subject: string;
  text: string;
  /** Already cleaned of anything that could run or load; still shown in a sealed frame. */
  html: string;
  attachments: MailAttachment[];
  is_unread: boolean;
  sent_at: string;
  /** Who in the CRM sent it, for messages sent from here. */
  actor_name: string;
}

export interface MailList {
  threads: MailThread[];
  total: number;
  unread_total: number;
  new_total: number;
  status: MailStatus;
}

export interface MailThreadDetail {
  thread: MailThread;
  messages: MailMessage[];
  lead: { id: number; name: string; email: string; status: string; assigned_name: string | null } | null;
  status: MailStatus;
}

export type MailVisibility = "everyone" | "admins";

export interface MailSettings extends MailStatus {
  sync_days: number;
  visibility: MailVisibility;
  from_name: string;
  signature: string;
  messages: number;
}

/** What may be attached to an email: Gmail's own ceiling is 25 MB, and this leaves room for encoding. */
export const MAIL_MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
