import "server-only";
import postgres from "postgres";
import { env } from "./env";

export type Tx = postgres.TransactionSql;

const globalForDb = globalThis as unknown as { __cobuySql?: postgres.Sql };

/** The app-role connection pool. The app role cannot bypass row-level security. */
export function sql(): postgres.Sql {
  if (!globalForDb.__cobuySql) {
    const pooled = env().DATABASE_POOLER === "transaction";
    globalForDb.__cobuySql = postgres(env().DATABASE_URL, {
      max: pooled ? 1 : 10,
      prepare: !pooled,
      idle_timeout: 20,
      onnotice: () => {},
      // Never let the driver print query parameters in errors or debug output.
      debug: false,
    });
  }
  return globalForDb.__cobuySql;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Runs `fn` in a transaction where row-level security sees `userId` as the caller.
 * Every query that touches group data must go through this.
 */
export async function withUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!UUID.test(userId)) throw new Error("withUser requires a user id");
  return sql().begin(async (tx) => {
    await tx`SELECT set_config('app.user_id', ${userId}, true)`;
    return fn(tx);
  }) as Promise<T>;
}

/** Runs `fn` with no user context. Only the auth functions are useful here. */
export async function anonymous<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return sql().begin(async (tx) => {
    await tx`SELECT set_config('app.user_id', '', true)`;
    return fn(tx);
  }) as Promise<T>;
}
