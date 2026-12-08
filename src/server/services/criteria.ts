import { and, asc, desc, eq, isNull, ne } from "drizzle-orm";
import { evaluateDevice } from "@/engine/evaluate";
import { frameworkChecksum } from "@/engine/frameworks/checksum";
import { nextVersion, summarizeIssues, validateFramework, type FrameworkIssue } from "@/engine/frameworks/validate";
import type { FrameworkDefinition, GradeKey } from "@/engine/types";
import { GRADE_ORDER } from "@/engine/types";
import type { Staff } from "../auth/staff";
import type { Db } from "../db/client";
import { activityLog, devices, deviceSpecs, evidence, frameworks } from "../db/schema";
import { DraftExistsError, NotFoundError, ValidationError } from "../errors";
import * as evaluations from "./evaluations";
import { getActiveFramework } from "./frameworks";
import { toEvidenceLevels, toSpecSnapshot } from "./mappers";

type Issue = FrameworkIssue;
type Counts = { up: number; down: number; same: number };
export type PreviewRow = {
  slug: string;
  name: string;
  active: { score: number; grade: GradeKey };
  draft: { score: number; grade: GradeKey };
  change: "up" | "down" | "same";
};

const NO_DRAFT = "There is no draft. Start one from the active version.";

/** Activity kind for starting or discarding a draft: unpublished work, kept off the public overview. */
export const DRAFT_ACTIVITY = "framework_draft";

async function findDraft(db: Db) {
  const [row] = await db.select().from(frameworks).where(eq(frameworks.status, "draft")).limit(1);
  return row ?? null;
}

async function requireDraft(db: Db) {
  const row = await findDraft(db);
  if (!row) throw new NotFoundError(NO_DRAFT);
  return row;
}

async function issuesFor(db: Db, definition: FrameworkDefinition, draftId: string): Promise<Issue[]> {
  const published = await db.select({ version: frameworks.version }).from(frameworks).where(ne(frameworks.id, draftId));
  return validateFramework(definition, { publishedVersions: published.map((p) => p.version) });
}

const order = { draft: 0, active: 1, retired: 2 } as const;

export async function listFrameworks(db: Db) {
  const rows = await db
    .select({ id: frameworks.id, version: frameworks.version, name: frameworks.name, status: frameworks.status, publishedAt: frameworks.publishedAt, checksum: frameworks.checksum })
    .from(frameworks)
    .orderBy(desc(frameworks.publishedAt));
  // Newest published first; a draft has no publish date and is placed first by status below.
  return rows
    .map((r) => ({ ...r, publishedAt: r.publishedAt?.toISOString() ?? null }))
    .sort((a, b) => order[a.status] - order[b.status]);
}

export async function getDraft(db: Db): Promise<{ id: string; definition: FrameworkDefinition; issues: Issue[] } | null> {
  const row = await findDraft(db);
  if (!row) return null;
  return { id: row.id, definition: row.definition, issues: await issuesFor(db, row.definition, row.id) };
}

export async function createDraft(db: Db, actor: Staff): Promise<{ id: string; definition: FrameworkDefinition }> {
  if (await findDraft(db)) throw new DraftExistsError();
  const active = await getActiveFramework(db);
  const definition: FrameworkDefinition = { ...structuredClone(active.definition), version: nextVersion(active.version) };
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(frameworks)
      .values({ code: definition.code, version: definition.version, name: definition.name, status: "draft", definition, checksum: frameworkChecksum(definition) })
      .onConflictDoNothing()
      .returning({ id: frameworks.id });
    if (!row) {
      // Someone else started a draft between the check above and this insert (one draft at a time).
      if (await findDraft(tx as unknown as Db)) throw new DraftExistsError();
      throw new ValidationError(`Version ${definition.version} already exists, so the draft could not be started.`);
    }
    await tx.insert(activityLog).values({ kind: DRAFT_ACTIVITY, text: `Started draft v${definition.version}`, actorId: actor.id });
    return { id: row.id, definition };
  });
}

export async function saveDraft(db: Db, actor: Staff, input: FrameworkDefinition): Promise<{ issues: Issue[] }> {
  const draft = await requireDraft(db);
  const active = await getActiveFramework(db);
  const definition: FrameworkDefinition = {
    ...input,
    code: active.code,
    version: typeof input.version === "string" ? input.version.trim() : input.version,
    sample: true,
    missingPolicy: "zero_and_flag",
  };
  const [clash] = await db
    .select({ id: frameworks.id })
    .from(frameworks)
    .where(and(eq(frameworks.code, definition.code), eq(frameworks.version, definition.version), ne(frameworks.id, draft.id)))
    .limit(1);
  if (clash) throw new ValidationError(`Version ${definition.version} is already published. Choose a new version.`);
  // Only a row that is still a draft may be written: a publish can land between the lookup and here.
  const saved = await db
    .update(frameworks)
    .set({ code: definition.code, version: definition.version, name: definition.name, definition, checksum: frameworkChecksum(definition) })
    .where(and(eq(frameworks.id, draft.id), eq(frameworks.status, "draft")))
    .returning({ id: frameworks.id });
  if (saved.length === 0) throw new NotFoundError(NO_DRAFT);
  return { issues: await issuesFor(db, definition, draft.id) };
}

export async function discardDraft(db: Db, actor: Staff): Promise<void> {
  const draft = await requireDraft(db);
  await db.transaction(async (tx) => {
    const removed = await tx.delete(frameworks).where(and(eq(frameworks.id, draft.id), eq(frameworks.status, "draft"))).returning({ id: frameworks.id });
    if (removed.length === 0) throw new NotFoundError(NO_DRAFT);
    await tx.insert(activityLog).values({ kind: DRAFT_ACTIVITY, text: `Discarded draft v${draft.version}`, actorId: actor.id });
  });
}

const changeRank = { down: 0, up: 1, same: 2 } as const;

async function compareDevices(db: Db, active: FrameworkDefinition, draft: FrameworkDefinition) {
  const devs = await db
    .select({ id: devices.id, slug: devices.slug, name: devices.name, category: devices.category, spec: deviceSpecs })
    .from(devices)
    .innerJoin(deviceSpecs, eq(deviceSpecs.deviceId, devices.id))
    .where(isNull(devices.archivedAt));
  const evidenceRows = await db.select().from(evidence);
  const rows: PreviewRow[] = devs.map((d) => {
    const input = { spec: toSpecSnapshot(d.spec, d.category), evidence: toEvidenceLevels(evidenceRows.filter((e) => e.deviceId === d.id)) };
    const a = evaluateDevice(input, active);
    const b = evaluateDevice(input, draft);
    const delta = GRADE_ORDER.indexOf(a.awardedGrade) - GRADE_ORDER.indexOf(b.awardedGrade);
    return {
      slug: d.slug,
      name: d.name,
      active: { score: a.total, grade: a.awardedGrade },
      draft: { score: b.total, grade: b.awardedGrade },
      change: delta > 0 ? "up" : delta < 0 ? "down" : "same",
    };
  });
  rows.sort((x, y) => changeRank[x.change] - changeRank[y.change] || x.name.localeCompare(y.name));
  const counts: Counts = { up: 0, down: 0, same: 0 };
  for (const r of rows) counts[r.change] += 1;
  return { rows, counts };
}

export async function previewDraft(db: Db): Promise<{ rows: PreviewRow[]; counts: Counts }> {
  const draft = await requireDraft(db);
  const issues = await issuesFor(db, draft.definition, draft.id);
  if (issues.length > 0) throw new ValidationError(summarizeIssues(issues.length));
  const active = await getActiveFramework(db);
  return compareDevices(db, active.definition, draft.definition);
}

export function gradeChangeSummary(counts: Counts): string {
  const n = counts.up + counts.down;
  if (n === 0) return "No device changes grade";
  const parts = [counts.down > 0 ? `${counts.down} down` : null, counts.up > 0 ? `${counts.up} up` : null].filter(Boolean);
  return `${n} ${n === 1 ? "device changes" : "devices change"} grade: ${parts.join(", ")}`;
}

/** The preview counts as the publish confirmation states them: grade changes up and down, then the rest. */
export function previewCountsText(counts: Counts): string {
  if (counts.up + counts.down === 0) return `No device changes grade. All ${counts.same} keep their grade.`;
  const rest = counts.same === 1 ? "1 device keeps its grade." : `${counts.same} devices keep their grade.`;
  return `${gradeChangeSummary(counts)}. ${rest}`;
}

export async function publishDraft(db: Db, actor: Staff, confirmVersion: string): Promise<{ version: string; reevaluated: number; counts: Counts }> {
  return db.transaction(async (tx) => {
    const [draft] = await tx.select().from(frameworks).where(eq(frameworks.status, "draft")).limit(1).for("update");
    if (!draft) throw new NotFoundError(NO_DRAFT);
    const issues = await issuesFor(tx, draft.definition, draft.id);
    if (issues.length > 0) throw new ValidationError(summarizeIssues(issues.length));
    if (confirmVersion.trim() !== draft.version) throw new ValidationError(`Type the version label, ${draft.version}, to publish.`);

    const active = await getActiveFramework(tx);
    const { rows, counts } = await compareDevices(tx, active.definition, draft.definition);

    await tx.update(frameworks).set({ status: "retired" }).where(eq(frameworks.id, active.id));
    await tx.update(frameworks).set({ status: "active", publishedAt: new Date() }).where(eq(frameworks.id, draft.id));

    const slugs = await tx.select({ slug: devices.slug }).from(devices).where(isNull(devices.archivedAt)).orderBy(asc(devices.name));
    for (const { slug } of slugs) await evaluations.runEvaluation(tx as unknown as Db, slug, { actorId: actor.id });

    await tx.insert(activityLog).values({
      kind: "framework",
      text: `Published ${draft.name} v${draft.version}: ${gradeChangeSummary(counts)}`,
      actorId: actor.id,
    });
    return { version: draft.version, reevaluated: rows.length, counts };
  });
}
