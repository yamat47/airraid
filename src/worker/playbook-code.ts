import { and, eq, isNull } from "drizzle-orm";
import { playbooks } from "../../drizzle/schema";
import type { Db } from "./db";

// No vowels, so that six letters never spell a word, and no L, which reads as an I or a 1.
const LETTERS = "BCDFGHJKMNPQRSTVWXYZ";
const CODE_LENGTH = 6;
// The largest multiple of the 20 letters a byte reaches. A byte above it is drawn again, so that
// every letter is as likely as the next.
const UNBIASED_BYTES = 240;
const CODE_ATTEMPTS = 3;

function drawPlaybookCode(): string {
  let code = "";
  while (code.length < CODE_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(CODE_LENGTH))) {
      if (byte < UNBIASED_BYTES && code.length < CODE_LENGTH) {
        code += LETTERS.charAt(byte % LETTERS.length);
      }
    }
  }
  return code;
}

/**
 * Runs the write with a code no playbook has. The unique index decides, as it does for a user ID:
 * D1 reports the failed statement as a plain error, so the lookup comes after it and tells a code
 * that was taken, which is drawn again, from any other failure, which is thrown.
 */
export async function withNewPlaybookCode<Result>(
  db: Db,
  write: (code: string) => Promise<Result>,
): Promise<Result> {
  for (let attempt = 1; ; attempt += 1) {
    const code = drawPlaybookCode();
    try {
      return await write(code);
    } catch (error) {
      const holder = await db.query.playbooks.findFirst({
        columns: { id: true },
        where: eq(playbooks.code, code),
      });
      if (holder === undefined || attempt === CODE_ATTEMPTS) throw error;
    }
  }
}

// A playbook is without a code when the Worker of before the column wrote it, in the seconds a
// deploy takes between the migration and the upload. The scheduled handler calls this once a day.
export async function assignMissingPlaybookCodes(db: Db): Promise<void> {
  const rows = await db.select({ id: playbooks.id }).from(playbooks).where(isNull(playbooks.code));
  for (const { id } of rows) {
    await withNewPlaybookCode(db, (code) =>
      db
        .update(playbooks)
        .set({ code })
        .where(and(eq(playbooks.id, id), isNull(playbooks.code))),
    );
  }
}
