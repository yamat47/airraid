// The part of an R2 bucket that publishing calls (put, get, head, delete, list), over a Map in the
// page's memory.

type Stored = {
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly httpEtag: string;
};

export function createSampleBucket(): R2Bucket {
  const objects = new Map<string, Stored>();
  let writeCount = 0;

  const bucket = {
    async put(key: string, bytes: Uint8Array<ArrayBuffer>) {
      writeCount += 1;
      objects.set(key, { bytes, httpEtag: `"sample-${writeCount}"` });
    },
    async get(key: string) {
      const stored = objects.get(key);
      if (stored === undefined) return null;
      return { key, httpEtag: stored.httpEtag, body: new Blob([stored.bytes]).stream() };
    },
    async head(key: string) {
      const stored = objects.get(key);
      return stored === undefined ? null : { key, httpEtag: stored.httpEtag };
    },
    async delete(keys: string | readonly string[]) {
      for (const key of typeof keys === "string" ? [keys] : keys) objects.delete(key);
    },
    // Everything in one page: the sample holds the images of one playbook.
    async list({ prefix = "" }: { readonly prefix?: string } = {}) {
      const keys = [...objects.keys()].filter((key) => key.startsWith(prefix));
      return { objects: keys.map((key) => ({ key })), truncated: false as const };
    },
  };
  // Only what src/worker calls is here, which is less than the type names: a call to anything
  // else fails by its name, and the flow in e2e/ runs the sample to find it.
  return bucket as unknown as R2Bucket;
}
