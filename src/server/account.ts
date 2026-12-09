import "server-only";
import { withUser } from "./db";

/**
 * Records a deletion request. Erasure itself runs as a reviewed job once counsel has
 * confirmed retention rules (compliance checklist item 2); until then the request is
 * recorded, audited and shown to the user.
 */
export async function requestAccountDeletion(userId: string, requestId: string) {
  await withUser(userId, async (tx) => {
    await tx`UPDATE users SET deletion_requested_at = now()
             WHERE id = ${userId} AND deletion_requested_at IS NULL`;
    await tx`INSERT INTO audit_events (actor_id, action, target_type, target_id, request_id)
             VALUES (${userId}, 'account.deletion_requested', 'user', ${userId}, ${requestId})`;
  });
}

export async function cancelAccountDeletion(userId: string, requestId: string) {
  await withUser(userId, async (tx) => {
    await tx`UPDATE users SET deletion_requested_at = NULL WHERE id = ${userId}`;
    await tx`INSERT INTO audit_events (actor_id, action, target_type, target_id, request_id)
             VALUES (${userId}, 'account.deletion_cancelled', 'user', ${userId}, ${requestId})`;
  });
}
