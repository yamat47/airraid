import { useEffect, useState } from "react";
import type { PublishedSnapshot } from "../../shared/api";
import { getPlaybook, getSnapshot, getSnapshotImage } from "../editor/api";
import type { PublishedLinks } from "../published/types";

export type PublishedSample = {
  readonly title: string;
  readonly snapshot: PublishedSnapshot;
  readonly imageUrl: PublishedLinks["imageUrl"];
};

type PublishedSampleState =
  | { readonly status: "loading" }
  | { readonly status: "failed" }
  | ({ readonly status: "ready" } & PublishedSample);

/**
 * What is published of the sample playbook, read from the page's API. The images are in the
 * page's memory, where no address reaches them, so each is read through the API and handed to
 * the screen as an object URL, which lasts as long as the component that asked.
 */
export function usePublishedSample(playbookId: string): PublishedSampleState {
  const [state, setState] = useState<PublishedSampleState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const objectUrls: string[] = [];

    const load = async (): Promise<PublishedSample> => {
      const [{ playbook }, { snapshot }] = await Promise.all([
        getPlaybook(playbookId, signal),
        getSnapshot(playbookId, signal),
      ]);
      if (snapshot === null) throw new Error("nothing is published of the sample");
      const urls = new Map<string, string>();
      await Promise.all(
        snapshot.items.map(async ({ playId, version }) => {
          const image = await getSnapshotImage(playbookId, playId, version, signal);
          // The page's API answers a request that was called off like any other.
          if (signal.aborted) return;
          const url = URL.createObjectURL(image);
          objectUrls.push(url);
          urls.set(playId, url);
        }),
      );
      return {
        title: playbook.title,
        snapshot,
        imageUrl: (item) => urls.get(item.playId) ?? "",
      };
    };

    load().then(
      (published) => {
        if (!signal.aborted) setState({ status: "ready", ...published });
      },
      () => {
        if (!signal.aborted) setState({ status: "failed" });
      },
    );
    return () => {
      controller.abort();
      for (const url of objectUrls) URL.revokeObjectURL(url);
    };
  }, [playbookId]);

  return state;
}
