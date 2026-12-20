import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { plays } from "../../drizzle/schema";
import { PatchPlayRequest, type PlayConflictResponse, type PlayResponse } from "../shared/api";
import { authorize } from "./authorize";
import { createDb, type Db } from "./db";
import { apiError, parseJsonBody } from "./request";
import { requireProfile, requireSession, type SignedInEnv } from "./session";
import { touchPlaybook } from "./touch-playbook";

// /api/plays: one play. The play's playbook decides who may touch it.
export const playRoutes = new Hono<SignedInEnv>();

playRoutes.use(requireSession, requireProfile);

async function requirePlay(db: Db, playId: string) {
  const play = await db.query.plays.findFirst({ where: eq(plays.id, playId) });
  if (play === undefined) throw apiError(404, "not_found");
  return play;
}

// Optimistic locking ("Editing" in docs/design.md): the update applies only to the version the client
// sent, and a miss means another editor saved first, so the client gets the current row to resolve it.
playRoutes.patch("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const play = await requirePlay(db, c.req.param("id"));
  await authorize(db, {
    userId: c.var.user.id,
    playbookId: play.playbookId,
    action: "edit-plays",
  });
  const body = await parseJsonBody(c, PatchPlayRequest);

  const [updated] = await db
    .update(plays)
    .set({
      title: body.title,
      notes: body.notes,
      data: body.data,
      version: body.version + 1,
      updatedAt: Date.now(),
    })
    .where(and(eq(plays.id, play.id), eq(plays.version, body.version)))
    .returning();
  if (updated !== undefined) {
    // After the write and only when it applied: a save that lost to another editor changed nothing.
    await touchPlaybook(db, updated.playbookId, updated.updatedAt);
    return c.json<PlayResponse>({ play: updated });
  }

  const current = await requirePlay(db, play.id);
  return c.json<PlayConflictResponse>({ error: "version_conflict", play: current }, 409);
});

playRoutes.delete("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const play = await requirePlay(db, c.req.param("id"));
  await authorize(db, {
    userId: c.var.user.id,
    playbookId: play.playbookId,
    action: "edit-plays",
  });

  await db.batch([
    db.delete(plays).where(eq(plays.id, play.id)),
    touchPlaybook(db, play.playbookId, Date.now()),
  ]);

  return c.body(null, 204);
});
