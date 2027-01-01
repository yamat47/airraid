import type { PlaybookResponse } from "../../../shared/api";
import { createPlaybook } from "../api";
import { SAMPLE_PLAYS, SAMPLE_TAGS } from "./plays";
import { STARTER_TEMPLATES } from "./templates";

// What a playbook starts with goes in the request that creates it ("The editor page" in docs/design.md):
// one request however much that is, and a playbook that holds all of it or does not exist.

/** Creates a playbook as a user starts one: no plays, and the starter templates. */
export function createNewPlaybook(title: string): Promise<PlaybookResponse> {
  return createPlaybook({ title, templates: [...STARTER_TEMPLATES] });
}

/**
 * Creates the sample playbook: the starter templates, the tags, and the plays with theirs, two of
 * them hidden. It is the caller's own like any other. The empty list of playbooks offers it, and
 * the sample that opens without signing in is made by the same request, so the two never differ.
 */
export function createSamplePlaybook(): Promise<PlaybookResponse> {
  return createPlaybook({
    title: "Sample playbook",
    templates: [...STARTER_TEMPLATES],
    tags: [...SAMPLE_TAGS],
    plays: SAMPLE_PLAYS.map(({ title, tags, notes, data, hidden }) => ({
      title,
      notes,
      data,
      hidden: hidden === true,
      tags: [...tags],
    })),
  });
}
