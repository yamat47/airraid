import type { PublishedTag } from "../../shared/api";
import type { TagColor } from "../../shared/tags";

// A tag as a mark with its name, and as a square where only the color fits (tags.css).

export function TagChip({ tag }: { readonly tag: PublishedTag }) {
  return (
    <span className="tag" data-tag-color={tag.color}>
      {tag.name}
    </span>
  );
}

export function TagSquare({ color }: { readonly color: TagColor }) {
  return <span className="tag-square" data-tag-color={color} aria-hidden="true" />;
}
