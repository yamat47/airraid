import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import type { PublishedItem, PublishedSnapshot } from "../../../shared/api";
import type { PublishedLinks } from "../../published/types";
import { getSnapshotImage, isApiInPage, snapshotImagePath } from "../api";
import { usePlaybookPlace } from "./place";

type ImageKey = readonly [playId: string, version: number];

type HeldImages = {
  /** The images these are, as `wantedImages` writes them. */
  readonly wanted: string;
  readonly urlOf: ReadonlyMap<string, string>;
};

// A version makes an image one picture for good, so the two name what an address is held for.
function wantedImages(snapshot: PublishedSnapshot | null): string {
  if (snapshot === null) return "";
  const keys: ImageKey[] = snapshot.items.map((item) => [item.playId, item.version]);
  return JSON.stringify(keys);
}

// Where the API answers in the page, an image has no address a browser could ask, so each is read
// through the client and held as an object URL for as long as the page shows that version. Null
// until they are all read. Where the API is on the page's origin, this reads nothing.
function useImagesReadInPage(playbookId: string, wanted: string): HeldImages | null {
  const [held, setHeld] = useState<HeldImages | null>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const isNeeded = isApiInPage() && wanted !== "";

  useEffect(() => {
    if (!isNeeded) return;
    const controller = new AbortController();
    const { signal } = controller;
    const objectUrls: string[] = [];
    const keys = JSON.parse(wanted) as readonly ImageKey[];

    Promise.all(
      keys.map(async ([playId, version]) => {
        const image = await getSnapshotImage(playbookId, playId, version, signal);
        // The page's API answers a request that was called off like any other.
        if (signal.aborted) return null;
        const url = URL.createObjectURL(image);
        objectUrls.push(url);
        return [playId, url] as const;
      }),
    ).then(
      (entries) => {
        if (signal.aborted) return;
        setHeld({ wanted, urlOf: new Map(entries.filter((entry) => entry !== null)) });
      },
      (error: unknown) => {
        if (!signal.aborted) setFailure(error instanceof Error ? error : new Error(String(error)));
      },
    );
    return () => {
      controller.abort();
      for (const url of objectUrls) URL.revokeObjectURL(url);
    };
  }, [isNeeded, playbookId, wanted]);

  // An image of the page's own that cannot be read is nothing a reload of the image would mend:
  // the route's error screen says so.
  if (failure !== null) throw failure;
  return held?.wanted === wanted ? held : null;
}

/**
 * Where the published version of a playbook has its images and its pages, for someone in the
 * playbook: the print layout and the page of a suspended playbook read it here. Null while the images are being read, which
 * only a page with the API in it has to wait for.
 */
export function usePublishedLinks(
  playbookId: string,
  snapshot: PublishedSnapshot | null,
): PublishedLinks | null {
  const place = usePlaybookPlace();
  const navigate = useNavigate();
  const wanted = wantedImages(snapshot);
  const held = useImagesReadInPage(playbookId, wanted);

  let imageUrl: (item: PublishedItem) => string;
  if (!isApiInPage()) {
    imageUrl = (item) => `/api${snapshotImagePath(playbookId, item.playId, item.version)}`;
  } else if (wanted === "") {
    imageUrl = () => "";
  } else if (held !== null) {
    imageUrl = (item) => held.urlOf.get(item.playId) ?? "";
  } else {
    return null;
  }

  return {
    imageUrl,
    overviewHref: place.viewPath(playbookId),
    // The pages of a playbook are one document. In the sample a load would start it over.
    follow: (href) => void navigate(href),
  };
}
