import { type ReactNode, useState } from "react";
import type { PublishedItem, PublishedSnapshot, PublishedTag } from "../../shared/api";
import { Overview } from "./Overview";
import { PlayScreen } from "./PlayScreen";
import { PrintLayout } from "./PrintLayout";
import type { NumberedItem, PlayNavigation, PublishedLinks } from "./types";

type PublishedPlaybookProps = {
  readonly title: string;
  readonly snapshot: PublishedSnapshot;
  readonly layout: "screen" | "print";
  readonly links: PublishedLinks;
  readonly navigation: PlayNavigation;
  /** What stands above the overview's grid: the page's own heading for the playbook. */
  readonly overviewHeader: ReactNode;
  /** The level of an open play's title: "h2" on a page that has a heading of its own above it. */
  readonly playTitleLevel: "h1" | "h2";
  /**
   * What an open play's bar offers besides the way back, on a page that has no header above the
   * play to offer it from.
   */
  readonly playAction?: (play: NumberedItem) => ReactNode;
  /**
   * What stands over an open play in place of its own title and tags, on a page that names the
   * play itself (`head` of `PlayScreen`).
   */
  readonly playHead?: ((play: NumberedItem) => ReactNode) | undefined;
  /**
   * A diagram did not load. The image routes answer only the versions of the current snapshot, so
   * the usual cause is a publish since this page read the snapshot, and reading it again fixes it.
   */
  readonly onImageError: () => void;
};

// The tags the published plays carry, each once, in the order they first appear.
function tagsOf(items: readonly PublishedItem[]): PublishedTag[] {
  const byName = new Map<string, PublishedTag>();
  for (const item of items) {
    for (const tag of item.tags) {
      if (!byName.has(tag.name)) byName.set(tag.name, tag);
    }
  }
  return [...byName.values()];
}

// What is published of a playbook, as a reader goes through it: the overview, one play at a time,
// or the print layout. The view page and the editor's View both render this; they differ in
// where the images are read from and in what the address bar does (`links`, `navigation`).
export function PublishedPlaybook({
  title,
  snapshot,
  layout,
  links,
  navigation,
  overviewHeader,
  playTitleLevel,
  playAction,
  playHead,
  onImageError,
}: PublishedPlaybookProps) {
  // The names of the tags the overview is narrowed to. It is kept here and not in the overview,
  // so a play opened from a narrowed overview moves among the plays that were on it.
  const [filter, setFilter] = useState<readonly string[]>([]);

  if (layout === "print") {
    // Keyed by the publish, so the count of loaded diagrams starts over with a new set of images.
    return (
      <PrintLayout
        key={snapshot.publishedAt}
        title={title}
        snapshot={snapshot}
        links={links}
        onImageError={onImageError}
      />
    );
  }

  const tags = tagsOf(snapshot.items);
  // A tag that the next publish no longer has drops out of the filter with it.
  const activeFilter = filter.filter((name) => tags.some((tag) => tag.name === name));
  const numbered = snapshot.items.map((item, index) => ({ item, number: index + 1 }));
  const shown = numbered.filter(({ item }) =>
    activeFilter.every((name) => item.tags.some((tag) => tag.name === name)),
  );

  // A play that the filter leaves out can still be opened by its address: it is then shown among
  // all the plays.
  const { openPlayId } = navigation;
  const openAmong = shown.some(({ item }) => item.playId === openPlayId) ? shown : numbered;
  const openIndex = openAmong.findIndex(({ item }) => item.playId === openPlayId);
  const openPlay = openAmong[openIndex];
  if (openPlay === undefined) {
    return (
      <Overview
        header={overviewHeader}
        playCount={numbered.length}
        items={shown}
        tags={tags}
        filter={activeFilter}
        onFilterChange={setFilter}
        links={links}
        navigation={navigation}
        onImageError={onImageError}
      />
    );
  }
  return (
    <PlayScreen
      items={openAmong}
      index={openIndex}
      links={links}
      navigation={navigation}
      titleLevel={playTitleLevel}
      action={playAction?.(openPlay)}
      head={playHead?.(openPlay)}
      onImageError={onImageError}
    />
  );
}
