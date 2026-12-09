import "server-only";
import { withUser } from "./db";
import {
  computeScenario,
  EMPTY_VALUES,
  SCENARIO_INPUT_KEYS,
  type Provenance,
  type ScenarioInputKey,
  type ScenarioResult,
  type ScenarioValues,
} from "@/lib/scenario";

export class ScenarioError extends Error {
  constructor(public code: "limit" | "not_found") {
    super(code);
  }
}

export interface InputMeta {
  provenance: Provenance;
  sourceNote: string | null;
  updatedByName: string | null;
  updatedAt: Date;
}

export interface ScenarioSummary {
  id: string;
  name: string;
  createdByName: string | null;
  updatedByName: string | null;
  updatedAt: Date;
  result: ScenarioResult;
}

export interface ScenarioDetail extends ScenarioSummary {
  values: ScenarioValues;
  meta: Partial<Record<ScenarioInputKey, InputMeta>>;
}

type InputRow = {
  scenario_id: string;
  input_key: ScenarioInputKey;
  value: string;
  provenance: Provenance;
  source_note: string | null;
  name: string | null;
  updated_at: Date;
};

function toValues(rows: InputRow[]): { values: ScenarioValues; meta: Partial<Record<ScenarioInputKey, InputMeta>> } {
  const values: ScenarioValues = { ...EMPTY_VALUES };
  const meta: Partial<Record<ScenarioInputKey, InputMeta>> = {};
  for (const r of rows) {
    if (r.input_key === "interest_rate") values.interest_rate = trimDecimal(r.value);
    else if (r.input_key === "tenure_months") values.tenure_months = Number.parseInt(r.value, 10);
    else values[r.input_key] = BigInt(r.value.split(".")[0]);
    meta[r.input_key] = { provenance: r.provenance, sourceNote: r.source_note, updatedByName: r.name, updatedAt: r.updated_at };
  }
  return { values, meta };
}

/** "8.350" → "8.35", "9.000" → "9". Works on the string, never through a float. */
function trimDecimal(s: string): string {
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}

async function inputsFor(tx: Parameters<Parameters<typeof withUser>[1]>[0], ids: string[]) {
  if (!ids.length) return [] as InputRow[];
  return tx<InputRow[]>`
    SELECT i.scenario_id, i.input_key, i.value::text AS value, i.provenance, i.source_note, u.display_name AS name, i.updated_at
    FROM scenario_inputs i LEFT JOIN users u ON u.id = i.updated_by
    WHERE i.scenario_id = ANY(${ids}::uuid[])`;
}

export async function listScenarios(userId: string, groupId: string): Promise<ScenarioSummary[] | null> {
  return withUser(userId, async (tx) => {
    const [ok] = await tx<{ ok: boolean }[]>`SELECT is_active_member(${groupId}) AS ok`;
    if (!ok?.ok) return null;
    const rows = await tx<{ id: string; name: string; created_by_name: string | null; updated_by_name: string | null; updated_at: Date }[]>`
      SELECT s.id, s.name, c.display_name AS created_by_name, m.display_name AS updated_by_name, s.updated_at
      FROM scenarios s
      LEFT JOIN users c ON c.id = s.created_by
      LEFT JOIN users m ON m.id = s.updated_by
      WHERE s.group_id = ${groupId} AND s.archived_at IS NULL
      ORDER BY s.created_at`;
    const inputs = await inputsFor(tx, rows.map((r) => r.id));
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      createdByName: r.created_by_name,
      updatedByName: r.updated_by_name,
      updatedAt: r.updated_at,
      result: computeScenario(toValues(inputs.filter((i) => i.scenario_id === r.id)).values),
    }));
  });
}

export async function getScenario(userId: string, groupId: string, scenarioId: string): Promise<ScenarioDetail | null> {
  return withUser(userId, async (tx) => {
    const [s] = await tx<{ id: string; name: string; created_by_name: string | null; updated_by_name: string | null; updated_at: Date }[]>`
      SELECT s.id, s.name, c.display_name AS created_by_name, m.display_name AS updated_by_name, s.updated_at
      FROM scenarios s
      LEFT JOIN users c ON c.id = s.created_by
      LEFT JOIN users m ON m.id = s.updated_by
      WHERE s.id = ${scenarioId} AND s.group_id = ${groupId} AND s.archived_at IS NULL`;
    if (!s) return null;
    const { values, meta } = toValues(await inputsFor(tx, [s.id]));
    return {
      id: s.id,
      name: s.name,
      createdByName: s.created_by_name,
      updatedByName: s.updated_by_name,
      updatedAt: s.updated_at,
      values,
      meta,
      result: computeScenario(values),
    };
  });
}

export async function createScenario(userId: string, groupId: string, name: string, requestId: string): Promise<string> {
  try {
    return await withUser(userId, async (tx) => {
      const [row] = await tx<{ id: string }[]>`
        INSERT INTO scenarios (group_id, name, created_by, updated_by)
        VALUES (${groupId}, ${name}, ${userId}, ${userId}) RETURNING id`;
      await tx`INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id, request_id)
               VALUES (${userId}, ${groupId}, 'scenario.create', 'scenario', ${row.id}, ${requestId})`;
      await tx`UPDATE groups SET last_activity_at = now() WHERE id = ${groupId}`;
      return row.id;
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes("scenario limit reached")) throw new ScenarioError("limit");
    throw err;
  }
}

export interface InputUpdate {
  key: ScenarioInputKey;
  /** Stored value as a decimal string (paise, percent or months); null clears the input. */
  value: string | null;
  provenance: Provenance;
  sourceNote: string | null;
}

/** Replaces the scenario's inputs and name in one transaction. */
export async function saveScenario(
  userId: string,
  groupId: string,
  scenarioId: string,
  input: { name: string; inputs: InputUpdate[] },
  requestId: string,
) {
  await withUser(userId, async (tx) => {
    const updated = await tx`
      UPDATE scenarios SET name = ${input.name}, updated_by = ${userId}, updated_at = now()
      WHERE id = ${scenarioId} AND group_id = ${groupId} AND archived_at IS NULL RETURNING id`;
    if (!updated.length) throw new ScenarioError("not_found");
    for (const i of input.inputs) {
      if (!(SCENARIO_INPUT_KEYS as readonly string[]).includes(i.key)) throw new Error("unknown input");
      if (i.value === null) {
        await tx`DELETE FROM scenario_inputs WHERE scenario_id = ${scenarioId} AND input_key = ${i.key}`;
        continue;
      }
      await tx`
        INSERT INTO scenario_inputs (scenario_id, group_id, input_key, value, provenance, source_note, updated_by, updated_at)
        VALUES (${scenarioId}, ${groupId}, ${i.key}, ${i.value}, ${i.provenance}, ${i.sourceNote}, ${userId}, now())
        ON CONFLICT (scenario_id, input_key) DO UPDATE SET
          value = EXCLUDED.value, provenance = EXCLUDED.provenance, source_note = EXCLUDED.source_note,
          updated_by = EXCLUDED.updated_by, updated_at = now()
        WHERE scenario_inputs.value IS DISTINCT FROM EXCLUDED.value
           OR scenario_inputs.provenance IS DISTINCT FROM EXCLUDED.provenance
           OR scenario_inputs.source_note IS DISTINCT FROM EXCLUDED.source_note`;
    }
    // Amounts never go into the audit log.
    await tx`INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id, request_id)
             VALUES (${userId}, ${groupId}, 'scenario.update', 'scenario', ${scenarioId}, ${requestId})`;
    await tx`UPDATE groups SET last_activity_at = now() WHERE id = ${groupId}`;
  });
}

export async function archiveScenario(userId: string, groupId: string, scenarioId: string, requestId: string) {
  await withUser(userId, async (tx) => {
    const done = await tx`
      UPDATE scenarios SET archived_at = now(), updated_by = ${userId}, updated_at = now()
      WHERE id = ${scenarioId} AND group_id = ${groupId} AND archived_at IS NULL RETURNING id`;
    if (!done.length) throw new ScenarioError("not_found");
    await tx`INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id, request_id)
             VALUES (${userId}, ${groupId}, 'scenario.archive', 'scenario', ${scenarioId}, ${requestId})`;
  });
}
