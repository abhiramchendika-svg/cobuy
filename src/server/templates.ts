import "server-only";
import { withUser } from "./db";
import { flags } from "./flags";

export type TemplateStatus = "draft" | "approved" | "withdrawn";

export interface LegalTemplate {
  id: string;
  title: string;
  purpose: string;
  stateCode: string;
  version: string;
  documentUrl: string | null;
  reviewerName: string | null;
  reviewerEnrolment: string | null;
  reviewedOn: string | null;
  status: TemplateStatus;
  notes: string | null;
}

type Row = {
  id: string;
  title: string;
  purpose: string;
  state_code: string;
  version: string;
  document_url: string | null;
  reviewer_name: string | null;
  reviewer_enrolment: string | null;
  reviewed_on: string | null;
  status: TemplateStatus;
  notes: string | null;
};

const COLUMNS = `id, title, purpose, state_code, version, document_url, reviewer_name, reviewer_enrolment,
  reviewed_on::text AS reviewed_on, status, notes`;

const toTemplate = (r: Row): LegalTemplate => ({
  id: r.id,
  title: r.title,
  purpose: r.purpose,
  stateCode: r.state_code,
  version: r.version,
  documentUrl: r.document_url,
  reviewerName: r.reviewer_name,
  reviewerEnrolment: r.reviewer_enrolment,
  reviewedOn: r.reviewed_on,
  status: r.status,
  notes: r.notes,
});

/**
 * Approved templates for a state, for members. Always empty while FLAG_LEGAL_TEMPLATES is
 * off: until a lawyer in that state has reviewed a template and the approval is recorded,
 * members get the checklist and a lawyer handoff instead.
 */
export async function listApprovedTemplates(userId: string, stateCode: string): Promise<LegalTemplate[]> {
  if (!flags().legalTemplates) return [];
  const rows = await withUser(userId, (tx) =>
    tx<Row[]>`SELECT ${tx.unsafe(COLUMNS)} FROM legal_templates
              WHERE status = 'approved' AND state_code = ${stateCode} ORDER BY lower(title), version`,
  );
  return rows.map(toTemplate);
}

export async function listAllTemplates(adminId: string): Promise<LegalTemplate[]> {
  const rows = await withUser(adminId, (tx) =>
    tx<Row[]>`SELECT ${tx.unsafe(COLUMNS)} FROM legal_templates ORDER BY status, lower(title), version`,
  );
  return rows.map(toTemplate);
}

export type TemplateInput = Omit<LegalTemplate, "id">;

export class TemplateError extends Error {
  constructor(public code: "duplicate" | "incomplete_review") {
    super(code);
  }
}

/** Staff only (RLS). Approval needs a named, enrolled reviewer, a date and the document (database CHECK). */
export async function saveTemplate(adminId: string, id: string | null, t: TemplateInput, requestId: string): Promise<string> {
  try {
    return await withUser(adminId, async (tx) => {
      let savedId: string;
      if (id) {
        const rows = await tx<{ id: string }[]>`
          UPDATE legal_templates SET title = ${t.title}, purpose = ${t.purpose}, state_code = ${t.stateCode},
            version = ${t.version}, document_url = ${t.documentUrl}, reviewer_name = ${t.reviewerName},
            reviewer_enrolment = ${t.reviewerEnrolment}, reviewed_on = ${t.reviewedOn}, status = ${t.status},
            notes = ${t.notes}, updated_by = ${adminId}, updated_at = now()
          WHERE id = ${id} RETURNING id`;
        if (!rows.length) throw new Error("not found");
        savedId = rows[0].id;
      } else {
        const [row] = await tx<{ id: string }[]>`
          INSERT INTO legal_templates (title, purpose, state_code, market_id, version, document_url, reviewer_name,
            reviewer_enrolment, reviewed_on, status, notes, updated_by)
          VALUES (${t.title}, ${t.purpose}, ${t.stateCode}, ${t.stateCode === "TG" ? "in-tg-hyderabad" : null}, ${t.version},
            ${t.documentUrl}, ${t.reviewerName}, ${t.reviewerEnrolment}, ${t.reviewedOn}, ${t.status}, ${t.notes}, ${adminId})
          RETURNING id`;
        savedId = row.id;
      }
      await tx`INSERT INTO audit_events (actor_id, action, target_type, target_id, request_id)
               VALUES (${adminId}, ${id ? "admin.template.update" : "admin.template.create"}, 'legal_template', ${savedId}, ${requestId})`;
      return savedId;
    });
  } catch (err) {
    if (err instanceof Error && /legal_templates_state_code_title_version_key/.test(err.message)) throw new TemplateError("duplicate");
    if (err instanceof Error && /legal_templates_check/.test(err.message)) throw new TemplateError("incomplete_review");
    throw err;
  }
}
