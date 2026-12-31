import type { Playbook } from "../../../shared/api";
import {
  createPlay,
  createPlaybook,
  createTag,
  createTemplate,
  deletePlaybook,
  removeDeletedPlaybook,
  setPlayHidden,
} from "../api";
import { SAMPLE_PLAYS, SAMPLE_TAGS } from "./plays";
import { STARTER_TEMPLATES } from "./templates";

// The templates a new playbook starts with, one after the other: they are listed in the order
// they were made. A playbook without them is still a playbook, so a failure here stops nothing.
async function addStarterTemplates(playbookId: string): Promise<void> {
  try {
    for (const template of STARTER_TEMPLATES) await createTemplate(playbookId, template);
  } catch {
    // The coach finds an empty list of templates and makes their own.
  }
}

/** Creates a playbook as a coach starts one: no plays, and the starter templates. */
export async function createNewPlaybook(title: string): Promise<{ readonly playbook: Playbook }> {
  const created = await createPlaybook({ title });
  await addStarterTemplates(created.playbook.id);
  return created;
}

/**
 * Creates the sample playbook: the starter templates, the tags, and the plays with theirs, two of
 * them hidden. It is the caller's own like any other. The empty list of playbooks offers it, and
 * the sample that opens without signing in is made by the same requests, so the two never differ.
 * A playbook with some of the plays is not the sample: when a request fails, what was made is
 * taken away again, for good and not into the deleted playbooks, before the failure is thrown.
 */
export async function createSamplePlaybook(): Promise<Playbook> {
  const { playbook } = await createNewPlaybook("Sample playbook");
  try {
    // The tags go in one after the other for their order, and first, so that a play is created
    // with the ones it carries.
    const tagIds = new Map<string, string>();
    for (const { name, color } of SAMPLE_TAGS) {
      const { tag } = await createTag(playbook.id, { name, color });
      tagIds.set(name, tag.id);
    }
    // So do the plays, since the Worker puts each after the last one.
    for (const { title, tags, notes, data, hidden } of SAMPLE_PLAYS) {
      const { play } = await createPlay(playbook.id, {
        title,
        notes,
        data,
        tagIds: tags.flatMap((name) => tagIds.get(name) ?? []),
      });
      // A play is created shown, and hiding it is a request of its own.
      if (hidden) await setPlayHidden(play.id, { hidden: true });
    }
    return playbook;
  } catch (error) {
    await deletePlaybook(playbook.id)
      .then(() => removeDeletedPlaybook(playbook.id))
      .catch(() => {});
    throw error;
  }
}
