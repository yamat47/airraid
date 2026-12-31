import { Hono } from "hono";
import initSqlJs from "sql.js";
import { user } from "../../drizzle/schema";
import type { StartSampleApi } from "../shared/sample";
import type { SessionUser } from "../worker/auth";
import { createDb } from "../worker/db";
import { playbookApi } from "../worker/playbook-api";
import { answerError, answerNotFound } from "../worker/request";
import type { SessionSourceEnv, StorageBindings } from "../worker/session";
import { createSampleBucket } from "./bucket";
import { createSampleDatabase } from "./database";

// The API of the sample: the Worker's own routes for playbooks (src/worker/playbook-api.ts), run
// in the page ("The sample" in docs/design.md). Three things are the sample's own, and they are
// all a route cannot tell apart from the Worker's: the caller is one fixed user, the database is
// SQLite in the page's memory with the migrations of drizzle/migrations applied, and the bucket
// is a Map. Nothing leaves the page, and a reload starts over.

// The numbered file names are the order drizzle-kit generated the migrations in.
const migrations = import.meta.glob<string>("../../drizzle/migrations/*.sql", {
  query: "?raw",
  import: "default",
  eager: true,
});

// Whoever opened the sample. The playbook is theirs, so every route answers as it does for an
// owner.
const SAMPLE_USER: SessionUser = {
  id: "sample-user",
  name: "You",
  email: "you@sample.invalid",
  emailVerified: true,
  image: null,
  handle: "you",
  suspendedAt: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

async function untilClockIsPast(time: number): Promise<void> {
  while (Date.now() <= time) await new Promise((resolve) => setTimeout(resolve, 1));
}

// The image upload reads its body as a stream (Request.body), which Firefox has only from
// version 162. Where a request has none, it gets one over the same bytes.
const hasBodyStream = "body" in Request.prototype;

async function withBodyStream(request: Request): Promise<Request> {
  if (hasBodyStream) return request;
  const bytes = await request.clone().arrayBuffer();
  return Object.defineProperty(request, "body", { value: new Blob([bytes]).stream() });
}

export const startSampleApi: StartSampleApi = async ({ wasmUrl }) => {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  const sqlite = new SQL.Database();
  for (const path of Object.keys(migrations).sort()) sqlite.run(migrations[path] ?? "");

  const env: StorageBindings = {
    DB: createSampleDatabase(sqlite),
    SNAPSHOTS: createSampleBucket(),
  };
  const { createdAt: _, updatedAt: __, ...row } = SAMPLE_USER;
  await createDb(env.DB).insert(user).values(row);

  const app = new Hono<SessionSourceEnv>();
  app.use(async (c, next) => {
    c.set("readSession", async () => SAMPLE_USER);
    await next();
  });
  app.route("/api", playbookApi);
  app.notFound(answerNotFound);
  app.onError(answerError);
  const answer = async (request: Request) => app.fetch(await withBodyStream(request), env);

  // The Worker orders tags and templates by the millisecond they were made in. Over the network
  // no two requests of one browser share a millisecond; in the page they do. So a request that
  // changes something waits for the one before it, and for the clock to move on.
  let lastChange = Promise.resolve(0);
  return {
    fetch: (request) => {
      if (request.method === "GET") return answer(request);
      const response = lastChange.then(untilClockIsPast).then(() => answer(request));
      lastChange = response.then(
        () => Date.now(),
        () => Date.now(),
      );
      return response;
    },
  };
};
