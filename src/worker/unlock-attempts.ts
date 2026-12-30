import { and, eq, gt, sql } from "drizzle-orm";
import { unlockAttempts } from "../../drizzle/schema";
import type { Db } from "./db";

// Ten failed attempts per ten minutes per key, counted in a fixed window.
const UNLOCK_WINDOW_MS = 10 * 60 * 1000;
const UNLOCK_MAX_ATTEMPTS = 10;

// Takes one of the window's attempts for this request, or answers false when none is left. It is
// one statement because requests that arrive together would all read the same count if the count
// were read and then written back: a burst of wrong passwords would cost a single attempt.
export async function claimUnlockAttempt(db: Db, key: string): Promise<boolean> {
  const now = Date.now();
  const isWindowOver = sql`${now} - ${unlockAttempts.windowStartedAt} >= ${UNLOCK_WINDOW_MS}`;
  const claimed = await db
    .insert(unlockAttempts)
    .values({ token: key, count: 1, windowStartedAt: now })
    .onConflictDoUpdate({
      target: unlockAttempts.token,
      set: {
        count: sql`case when ${isWindowOver} then 1 else ${unlockAttempts.count} + 1 end`,
        windowStartedAt: sql`case when ${isWindowOver} then ${now} else ${unlockAttempts.windowStartedAt} end`,
      },
      setWhere: sql`${isWindowOver} or ${unlockAttempts.count} < ${UNLOCK_MAX_ATTEMPTS}`,
    })
    .returning({ count: unlockAttempts.count });
  return claimed.length > 0;
}

// A right password is not an attempt at guessing, so it gives its place back.
export async function releaseUnlockAttempt(db: Db, key: string): Promise<void> {
  await db
    .update(unlockAttempts)
    .set({ count: sql`${unlockAttempts.count} - 1` })
    .where(and(eq(unlockAttempts.token, key), gt(unlockAttempts.count, 0)));
}
