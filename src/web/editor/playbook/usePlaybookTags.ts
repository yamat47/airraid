import { useRef, useState } from "react";
import type { Tag } from "../../../shared/api";
import type { TagColor } from "../../../shared/tags";
import { ApiError, createTag, deleteTag, setPlayTags, updateTag } from "../api";
import { useConfirm } from "../ui/Confirm";
import type { TagActions } from "./TagPicker";

type PlayTagIds = Readonly<Record<string, readonly string[]>>;

type UsePlaybookTagsOptions = {
  readonly playbookId: string;
  readonly initialTags: readonly Tag[];
  readonly initialPlayTagIds: PlayTagIds;
  /** Told what could not be saved, in a sentence for the coach. */
  readonly onFailure: (message: string) => void;
};

type PlaybookTags = {
  readonly tags: readonly Tag[];
  readonly playTagIds: PlayTagIds;
  readonly setTagsOfPlay: (playId: string, tagIds: readonly string[]) => void;
  /** Takes the tags a play was created with, which the Worker holds already. */
  readonly carry: (playId: string, tagIds: readonly string[]) => void;
  readonly tagActions: TagActions;
  /** Takes what the Worker holds, after the playbook was read again. */
  readonly replace: (tags: readonly Tag[], playTagIds: PlayTagIds) => void;
};

function isNameTaken(error: unknown): boolean {
  return error instanceof ApiError && error.code === "tag_name_taken";
}

// The tags of the open playbook and which play carries which. Every change shows at once and is
// taken back if the Worker does not take it. Tags are not part of a play's save: they do not move
// its version, so they do not pass through the saver.
export function usePlaybookTags({
  playbookId,
  initialTags,
  initialPlayTagIds,
  onFailure,
}: UsePlaybookTagsOptions): PlaybookTags {
  const confirm = useConfirm();
  const [tags, setTags] = useState<readonly Tag[]>(initialTags);
  const [playTagIds, setPlayTagIds] = useState<PlayTagIds>(initialPlayTagIds);
  // The last request sent per play. Two changes in a row are two requests, and only the answer
  // to the later one is what the play carries.
  const lastRequestRef = useRef(new Map<string, number>());

  const carry = (playId: string, tagIds: readonly string[]) => {
    setPlayTagIds((current) => ({ ...current, [playId]: tagIds }));
  };

  const setTagsOfPlay = (playId: string, tagIds: readonly string[]) => {
    const previous = playTagIds[playId] ?? [];
    const request = (lastRequestRef.current.get(playId) ?? 0) + 1;
    lastRequestRef.current.set(playId, request);
    const isLatest = () => lastRequestRef.current.get(playId) === request;
    carry(playId, tagIds);
    setPlayTags(playId, { tagIds: [...tagIds] })
      .then(({ tagIds: saved }) => {
        if (isLatest()) carry(playId, saved);
      })
      .catch(() => {
        if (!isLatest()) return;
        carry(playId, previous);
        onFailure("The tags of the play could not be saved. Try again.");
      });
  };

  const create = async (name: string, color: TagColor): Promise<Tag | null> => {
    try {
      const { tag } = await createTag(playbookId, { name, color });
      setTags((current) => [...current, tag]);
      return tag;
    } catch (error: unknown) {
      onFailure(
        isNameTaken(error)
          ? `A tag named "${name}" already exists.`
          : `The tag "${name}" could not be created. Try again.`,
      );
      return null;
    }
  };

  const update = (tagId: string, changes: { name?: string; color?: TagColor }) => {
    const previous = tags.find((tag) => tag.id === tagId);
    if (previous === undefined) return;
    const put = (next: Tag) => (current: readonly Tag[]) =>
      current.map((tag) => (tag.id === tagId ? next : tag));
    setTags(put({ ...previous, ...changes }));
    updateTag(tagId, changes)
      .then(({ tag }) => setTags(put(tag)))
      .catch((error: unknown) => {
        setTags(put(previous));
        onFailure(
          isNameTaken(error)
            ? `A tag named "${changes.name ?? previous.name}" already exists.`
            : `The tag "${previous.name}" could not be changed. Try again.`,
        );
      });
  };

  const remove = async (tag: Tag) => {
    const isConfirmed = await confirm({
      title: `Delete the tag "${tag.name}"?`,
      consequence: "It is taken off every play that carries it.",
      action: "Delete tag",
      isDestructive: true,
    });
    if (!isConfirmed) return;
    deleteTag(tag.id)
      .then(() => {
        setTags((current) => current.filter((other) => other.id !== tag.id));
        setPlayTagIds((current) =>
          Object.fromEntries(
            Object.entries(current).map(([playId, tagIds]) => [
              playId,
              tagIds.filter((tagId) => tagId !== tag.id),
            ]),
          ),
        );
      })
      .catch(() => onFailure(`The tag "${tag.name}" could not be deleted. Try again.`));
  };

  return {
    tags,
    playTagIds,
    setTagsOfPlay,
    carry,
    tagActions: { onCreate: create, onUpdate: update, onDelete: (tag) => void remove(tag) },
    replace: (nextTags, nextPlayTagIds) => {
      setTags(nextTags);
      setPlayTagIds(nextPlayTagIds);
    },
  };
}
