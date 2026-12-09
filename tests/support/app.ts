import { appRole } from "./db";

/** Runs raw SQL as the app role with a given user context, bypassing all app-level checks. */
export async function asApp<T>(userId: string | null, fn: (tx: typeof appRole) => Promise<T>) {
  return appRole.begin(async (tx) => {
    await tx`SELECT set_config('app.user_id', ${userId ?? ""}, true)`;
    return fn(tx as unknown as typeof appRole);
  }) as Promise<T>;
}
