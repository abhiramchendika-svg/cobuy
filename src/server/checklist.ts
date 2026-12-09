import "server-only";
import { withUser } from "./db";
import { CHECKLIST_ITEMS, CHECKLIST_KEYS, type ChecklistItem, type ChecklistStatus } from "@/lib/checklist";

export interface ChecklistEntry extends ChecklistItem {
  status: ChecklistStatus;
  note: string | null;
  updatedByName: string | null;
  updatedAt: Date | null;
}

export async function getChecklist(userId: string, groupId: string): Promise<ChecklistEntry[] | null> {
  return withUser(userId, async (tx) => {
    const [ok] = await tx<{ ok: boolean }[]>`SELECT is_active_member(${groupId}) AS ok`;
    if (!ok?.ok) return null;
    const rows = await tx<{ item_key: string; status: ChecklistStatus; note: string | null; name: string | null; updated_at: Date }[]>`
      SELECT c.item_key, c.status, c.note, u.display_name AS name, c.updated_at
      FROM checklist_states c LEFT JOIN users u ON u.id = c.updated_by
      WHERE c.group_id = ${groupId}`;
    const byKey = new Map(rows.map((r) => [r.item_key, r]));
    return CHECKLIST_ITEMS.map((item) => {
      const r = byKey.get(item.key);
      return {
        ...item,
        status: r?.status ?? "not_started",
        note: r?.note ?? null,
        updatedByName: r?.name ?? null,
        updatedAt: r?.updated_at ?? null,
      };
    });
  });
}

export async function updateChecklistItem(
  userId: string,
  groupId: string,
  input: { key: string; status: ChecklistStatus; note: string | null },
  requestId: string,
) {
  if (!CHECKLIST_KEYS.has(input.key)) throw new Error("unknown checklist item");
  await withUser(userId, async (tx) => {
    await tx`
      INSERT INTO checklist_states (group_id, item_key, status, note, updated_by, updated_at)
      VALUES (${groupId}, ${input.key}, ${input.status}, ${input.note}, ${userId}, now())
      ON CONFLICT (group_id, item_key) DO UPDATE SET
        status = EXCLUDED.status, note = EXCLUDED.note, updated_by = EXCLUDED.updated_by, updated_at = now()`;
    await tx`INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id, request_id)
             VALUES (${userId}, ${groupId}, 'checklist.update', 'checklist_item', ${input.key}, ${requestId})`;
    await tx`UPDATE groups SET last_activity_at = now() WHERE id = ${groupId}`;
  });
}
