import { and, asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { playTemplates } from "../../drizzle/schema";
import {
  CreateTemplateRequest,
  PatchTemplateRequest,
  type PlayTemplate,
  type TemplateConflictResponse,
  type TemplateResponse,
} from "../shared/api";
import { authorize } from "./authorize";
import { createDb, type Db } from "./db";
import { recordEvent } from "./events";
import { apiError, parseJsonBody } from "./request";
import { requireProfile, requireSession, type SignedInEnv } from "./session";
import { touchPlaybook } from "./touch-playbook";

// The templates of a playbook ("Templates" in docs/design.md): made under
// /api/playbooks/<id>/templates, saved and deleted under /api/templates/<id>. A play that starts
// from one is made by the play's own route with a copy of the diagram, so no route here knows
// about plays. Every coach of the playbook works with the same templates, so every route asks for
// "edit-plays".
export const playbookTemplateRoutes = new Hono<SignedInEnv>();
export const templateRoutes = new Hono<SignedInEnv>();

templateRoutes.use(requireSession, requireProfile);

/** The playbook's templates in the order they were made, which is the order they are shown in. */
export function findTemplates(db: Db, playbookId: string): Promise<PlayTemplate[]> {
  return db.query.playTemplates.findMany({
    where: eq(playTemplates.playbookId, playbookId),
    orderBy: [asc(playTemplates.createdAt), asc(playTemplates.id)],
  });
}

async function requireTemplate(db: Db, templateId: string): Promise<PlayTemplate> {
  const template = await db.query.playTemplates.findFirst({
    where: eq(playTemplates.id, templateId),
  });
  if (template === undefined) throw apiError(404, "not_found");
  return template;
}

playbookTemplateRoutes.post("/:id/templates", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "edit-plays" });
  const body = await parseJsonBody(c, CreateTemplateRequest);

  const now = Date.now();
  const template = {
    id: crypto.randomUUID(),
    playbookId,
    title: body.title,
    data: body.data,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
  await db.batch([
    db.insert(playTemplates).values(template),
    touchPlaybook(db, playbookId, now),
    recordEvent(db, {
      playbookId,
      actorId: c.var.user.id,
      action: "template.created",
      subject: { title: template.title },
      at: now,
    }),
  ]);

  return c.json<TemplateResponse>({ template }, 201);
});

// The optimistic locking of a play ("Editing" in docs/design.md): a template is drawn in the same
// editor and saved as it is edited, so two coaches on one template find out the same way.
templateRoutes.patch("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const template = await requireTemplate(db, c.req.param("id"));
  await authorize(db, {
    userId: c.var.user.id,
    playbookId: template.playbookId,
    action: "edit-plays",
  });
  const body = await parseJsonBody(c, PatchTemplateRequest);

  const [updated] = await db
    .update(playTemplates)
    .set({
      title: body.title,
      data: body.data,
      version: body.version + 1,
      updatedAt: Date.now(),
    })
    .where(and(eq(playTemplates.id, template.id), eq(playTemplates.version, body.version)))
    .returning();
  if (updated !== undefined) {
    await touchPlaybook(db, updated.playbookId, updated.updatedAt);
    return c.json<TemplateResponse>({ template: updated });
  }

  const current = await requireTemplate(db, template.id);
  return c.json<TemplateConflictResponse>({ error: "version_conflict", template: current }, 409);
});

// For good, unlike a play: the plays that started from the template are copies and stay, and a
// template is a few players to place again.
templateRoutes.delete("/:id", async (c) => {
  const db = createDb(c.env.DB);
  const template = await requireTemplate(db, c.req.param("id"));
  await authorize(db, {
    userId: c.var.user.id,
    playbookId: template.playbookId,
    action: "edit-plays",
  });

  await db.batch([
    db.delete(playTemplates).where(eq(playTemplates.id, template.id)),
    touchPlaybook(db, template.playbookId, Date.now()),
    recordEvent(db, {
      playbookId: template.playbookId,
      actorId: c.var.user.id,
      action: "template.deleted",
      subject: { title: template.title },
    }),
  ]);

  return c.body(null, 204);
});
