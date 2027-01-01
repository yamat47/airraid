import wasmUrl from "sql.js/dist/sql-wasm-browser.wasm?url";
import type { StartSampleApi } from "../../shared/sample";
import { setApiTransport } from "../editor/api";
import { publishPlaybook } from "../editor/playbook/usePublish";
import { createSamplePlaybook } from "../editor/starter/playbooks";

// The API's module is written against the Worker's runtime types and is compiled with the
// Worker's sources (tsconfig.worker.json), which do not load beside the DOM's. A glob is resolved
// by Vite and not by the compiler, so the page reaches the module through the one type the two
// sides share. It also makes the API, with SQLite, a chunk of its own.
const apiModules = import.meta.glob<{ readonly startSampleApi: StartSampleApi }>(
  "../../sample/api.ts",
);

export type Sample = {
  /** The sample playbook, which the page's API holds and nothing else does. */
  readonly playbookId: string;
};

// The sample as the page starts it ("The sample" in docs/design.md): the API in the page, every
// request of the editor's client sent to it, then the playbook made and published by the same
// requests a signed-in user's browser sends. So what the page shows is what the Worker's routes
// answered, and no request for it leaves the page.
async function start(): Promise<Sample> {
  const loadApi = apiModules["../../sample/api.ts"];
  if (loadApi === undefined) throw new Error("the build holds no API for the sample");
  const { startSampleApi } = await loadApi();
  const api = await startSampleApi({ wasmUrl });
  setApiTransport((path, init) =>
    api.fetch(new Request(new URL(`/api${path}`, window.location.origin), init)),
  );

  const { playbook } = await createSamplePlaybook();
  await publishPlaybook(playbook.id);
  return { playbookId: playbook.id };
}

let started: Promise<Sample> | undefined;

/** The sample of this page: started by the first call, and the same one for every call after. */
export function startSample(): Promise<Sample> {
  started ??= start();
  return started;
}
