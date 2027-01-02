import { migratePlayData, type PlayData } from "@yamat47/playmaker";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import {
  copyTitleOf,
  type DeletedPlay,
  type Person,
  PLAY_TITLE_MAX_LENGTH,
  type Play,
  type Playbook,
  type PlayTemplate,
  type PublishedSnapshot,
  type StoredPlayData,
  type Tag,
} from "../../../shared/api";
import { hasUnpublishedChanges, publishablePlays } from "../../../shared/publishing";
import { isOpenIn, isRoleAllowed, type Role } from "../../../shared/roles";
import { recordUsage, thenRecord } from "../../usage/usage";
import { useDocumentTitle } from "../../useDocumentTitle";
import { AppHeader } from "../AppHeader";
import {
  ApiError,
  createPlay,
  createTemplate,
  deletePlay,
  deletePlayForever,
  deleteTemplate,
  getPlaybook,
  getSnapshot,
  renamePlaybook,
  reorderPlays,
  restorePlay,
  setPlayHidden,
} from "../api";
import { useConfirm } from "../ui/Confirm";
import { MoreIcon, PlusIcon, ShareIcon } from "../ui/icons";
import { usePopover } from "../ui/usePopover";
import { EditorsDialog } from "./EditorsDialog";
import { InfoDialog } from "./InfoDialog";
import { LeaveGuard } from "./LeaveGuard";
import { ModeSwitch, type PlayNotInView } from "./ModeSwitch";
import { PlaybookSharing } from "./PlaybookSharing";
import { PlaybookSwitcher } from "./PlaybookSwitcher";
import { PlaybookTitle } from "./PlaybookTitle";
import { type LoadedDiagram, PlayDiagram } from "./PlayDiagram";
import { PlayHeader } from "./PlayHeader";
import { PlayNotes } from "./PlayNotes";
import { PlayRail } from "./PlayRail";
import { PlaysBar } from "./PlaysBar";
import { usePlaybookPlace } from "./place";
import { playsUnderFilter } from "./playFilter";
import { SaveStatus } from "./SaveStatus";
import { TemplateHeader } from "./TemplateHeader";
import { usePlaybookTags } from "./usePlaybookTags";
import { usePublish } from "./usePublish";
import { hashOf, readPlayId } from "./useRouterPlayNavigation";
import {
  type LocalCopy,
  type PlayChanges,
  type SavedKind,
  type TemplateChanges,
  useSaver,
} from "./useSaver";

type PlaybookWorkspaceProps = {
  readonly playbook: Playbook;
  readonly role: Role;
  /** The plays as loaded; from here on the page owns them. */
  readonly initialPlays: readonly Play[];
  readonly initialDeletedPlays: readonly DeletedPlay[];
  readonly initialTags: readonly Tag[];
  readonly initialPlayTagIds: Readonly<Record<string, readonly string[]>>;
  readonly initialTemplates: readonly PlayTemplate[];
  /** The users the plays name as the ones who saved them last, by id. */
  readonly people: Readonly<Record<string, Person>>;
  /** The playbook was created a moment ago, so its title opens as a field to type the name into. */
  readonly isNew: boolean;
  /** The owner handed the playbook to another member and stays in it as an editor. */
  readonly onTransferred: () => void;
};

// What a play and a template are called until the user names them.
const NEW_PLAY_TITLE = "Untitled play";
// The fields of a change, under the names the usage records have for them.
const EDITED_PARTS = [
  ["data", "diagram"],
  ["notes", "notes"],
  ["title", "title"],
] as const;
const NEW_TEMPLATE_TITLE = "Untitled template";

function toLoaded(play: Play | undefined): LoadedDiagram | null {
  return play === undefined ? null : { kind: "play", id: play.id, data: play.data };
}

function templateToLoaded(template: PlayTemplate): LoadedDiagram {
  return { kind: "template", id: template.id, data: template.data };
}

function isShown(loaded: LoadedDiagram | null, kind: SavedKind, id: string): boolean {
  return loaded?.kind === kind && loaded.id === id;
}

// The list with the changes applied to the row of that id.
function withRow<Row extends { readonly id: string }>(
  list: readonly Row[],
  id: string,
  changes: NoInfer<Partial<Row>>,
): Row[] {
  return list.map((row) => (row.id === id ? { ...row, ...changes } : row));
}

function insertAfter(plays: readonly Play[], play: Play, afterId: string): Play[] {
  const index = plays.findIndex((p) => p.id === afterId);
  const next = plays.filter((p) => p.id !== play.id);
  next.splice(index === -1 ? next.length : index + 1, 0, play);
  return next;
}

// The plays in the order of `playIds`. A play the order does not name goes to the end, where the
// Worker puts a play it has just added.
function orderedBy(plays: readonly Play[], playIds: readonly string[]): Play[] {
  const rank = (play: Play) => {
    const index = playIds.indexOf(play.id);
    return index === -1 ? playIds.length : index;
  };
  return [...plays].sort((a, b) => rank(a) - rank(b));
}

// Edit: the draft of a playbook. The header, the rail, and the open play (its title, its diagram,
// its notes) or the open template (its title and its diagram), with the saver that ties them to
// the API. Publishing from here makes the draft what the viewers see and goes to View, which
// shows it.
export function PlaybookWorkspace({
  playbook,
  role,
  initialPlays,
  initialDeletedPlays,
  initialTags,
  initialPlayTagIds,
  initialTemplates,
  people,
  isNew,
  onTransferred,
}: PlaybookWorkspaceProps) {
  const place = usePlaybookPlace();
  const navigate = useNavigate();
  const location = useLocation();
  const confirm = useConfirm();
  const [title, setTitle] = useState(playbook.title);
  // "Edit" comes first, so that a tab cut short still tells this page from View of the playbook.
  useDocumentTitle(`Edit: ${title}`);
  const [plays, setPlays] = useState<readonly Play[]>(initialPlays);
  const [deletedPlays, setDeletedPlays] = useState<readonly DeletedPlay[]>(initialDeletedPlays);
  const [templates, setTemplates] = useState<readonly PlayTemplate[]>(initialTemplates);
  // The play the address names is the one to open: the tab that leads here from View keeps the
  // play that was open there. An address without one, or with one this draft has not got, opens
  // the first play.
  const [loaded, setLoaded] = useState<LoadedDiagram | null>(() => {
    const addressed = readPlayId(location.hash);
    return toLoaded(initialPlays.find((play) => play.id === addressed) ?? initialPlays[0]);
  });
  const [notice, setNotice] = useState<string | null>(null);
  // The play deleted last, while the page still offers to take that back. Its entry among the
  // deleted plays is what the offer shows, so the offer ends with the entry.
  const [offeredId, setOfferedId] = useState<string | null>(null);
  const offered = deletedPlays.find((play) => play.id === offeredId) ?? null;
  // The deletions on their way to the Worker, which a restore asked for at once has to wait for.
  const deletionsRef = useRef(new Map<string, Promise<boolean>>());
  // The plays being restored: a second press for one of them, on the offer or in the list of
  // deleted plays, is not a second request. The state is the same set, for what is drawn.
  const restoringRef = useRef(new Set<string>());
  const recordedEditsRef = useRef(new Set<string>());
  const [restoringIds, setRestoringIds] = useState<readonly string[]>([]);
  const bodyRef = useRef<HTMLDivElement>(null);
  const restoreButtonRef = useRef<HTMLButtonElement>(null);
  // The row of the rail to focus once it is drawn: the offer's buttons are gone when they are
  // pressed, and the focus would be left on nothing.
  const rowToFocusRef = useRef<string | null>(null);
  const offerMessageId = useId();

  // The offer takes the focus when it comes up. It stands above the play, far from "Delete play"
  // for the keyboard, and the focus left on that button would delete the next play at a press.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the focus moves when another play is offered, not at every render
  useEffect(() => {
    restoreButtonRef.current?.focus();
  }, [offeredId]);

  // After every render, since the row to focus is drawn only once the rail has the restored play.
  useEffect(() => {
    const id = rowToFocusRef.current;
    if (id === null) return;
    const row = bodyRef.current?.querySelector<HTMLElement>(
      `[data-row-id="${CSS.escape(id)}"] .play-item-title`,
    );
    if (row === null || row === undefined) return;
    rowToFocusRef.current = null;
    row.focus();
  });
  const [isAddingPlay, setIsAddingPlay] = useState(false);
  const [isAddingTemplate, setIsAddingTemplate] = useState(false);
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isEditorsOpen, setIsEditorsOpen] = useState(false);
  // The tags the rail is narrowed to. Held here because a play added from outside the rail, from
  // the open template, has to clear it too.
  const [filterTagIds, setFilterTagIds] = useState<readonly string[]>([]);
  // Whether the list of plays has the screen, on a phone, where it is not beside the open play
  // (PlaysBar). A wider screen shows both whatever this says.
  const [isListShown, setIsListShown] = useState(false);
  const wasListShownRef = useRef(false);
  // What had the focus is not drawn any more when the list takes the screen or leaves it. The
  // list comes up with the focus on the open row, where the eye starts from, and leaves it on the
  // button that brings the list up.
  useEffect(() => {
    if (isListShown === wasListShownRef.current) return;
    wasListShownRef.current = isListShown;
    const body = bodyRef.current;
    const target = isListShown
      ? (body?.querySelector<HTMLElement>(".play-item-selected .play-item-title") ??
        body?.querySelector<HTMLElement>(".play-rail-close"))
      : body?.querySelector<HTMLElement>(".plays-bar-list");
    target?.focus();
  }, [isListShown]);
  const publisher = usePublish(playbook.id);
  const moreMenu = usePopover({ align: "end" });
  const tagging = usePlaybookTags({
    playbookId: playbook.id,
    initialTags,
    initialPlayTagIds,
    onFailure: setNotice,
  });
  // Undefined until the Worker answered, and left so when it did not: the badge then stays off
  // rather than claiming either way, and publishing still works.
  const [snapshot, setSnapshot] = useState<PublishedSnapshot | null | undefined>(undefined);
  // The order the Worker holds, as far as this page knows: the one loaded, read again, or last
  // accepted. A move that cannot be saved goes back to it.
  const savedOrderRef = useRef<readonly string[]>(initialPlays.map((play) => play.id));
  // One order request at a time. Two that are out together can be applied in either order, and the
  // rail would then show an order the Worker does not have.
  const orderQueueRef = useRef<{ isSending: boolean; wanted: readonly string[] | null }>({
    isSending: false,
    wanted: null,
  });
  const isMountedRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getSnapshot(playbook.id, controller.signal)
      .then((response) => setSnapshot(response.snapshot))
      .catch(() => {});
    return () => controller.abort();
  }, [playbook.id]);

  const saver = useSaver({
    onSaved: (saved) => {
      const { id, version, updatedAt } = saved.row;
      if (saved.kind === "play") {
        const { updatedBy } = saved.row;
        setPlays((current) => withRow(current, id, { version, updatedAt, updatedBy }));
      } else setTemplates((current) => withRow(current, id, { version, updatedAt }));
    },
    onConflict: (local, server) => {
      if (server.kind === "play") void resolveConflict(local, server.row);
      else void resolveTemplateConflict(local, server.row);
    },
    onGone: (kind, local) => {
      if (kind === "play") void keepDeletedPlay(local);
      else void keepDeletedTemplate(local);
    },
  });

  const selectedPlay =
    loaded?.kind === "play" ? (plays.find((play) => play.id === loaded.id) ?? null) : null;
  const selectedTemplate =
    loaded?.kind === "template"
      ? (templates.find((template) => template.id === loaded.id) ?? null)
      : null;
  // The open play is in the address, as it is in View, so that a reload opens it again. A
  // template has no place in View and none in the address.
  const openPlayId = selectedPlay?.id ?? null;
  useEffect(() => {
    if (readPlayId(location.hash) === openPlayId) return;
    void navigate(
      { hash: openPlayId === null ? "" : hashOf(openPlayId) },
      { replace: true, state: location.state },
    );
  }, [openPlayId, location.hash, location.state, navigate]);
  // Why the View tab cannot keep the open play, where it cannot: the published version has not
  // got it. Unknown until the published version is read, and then the tab keeps the play.
  const notInView: PlayNotInView | undefined =
    selectedPlay !== null &&
    snapshot != null &&
    !snapshot.items.some((item) => item.playId === selectedPlay.id)
      ? {
          title: selectedPlay.title === "" ? "Untitled play" : selectedPlay.title,
          reason: selectedPlay.hidden ? "hidden" : "unpublished",
        }
      : undefined;
  const hasChanges =
    snapshot !== undefined &&
    hasUnpublishedChanges(
      publishablePlays({ plays, tags: tagging.tags, playTagIds: tagging.playTagIds }),
      snapshot?.items ?? null,
    );

  // Runs when the answer arrives, so it is an effect event: it reads the list and the shown play of
  // the latest render, not of the render that sent the request. A local play is kept unless the
  // Worker's row is ahead of it: at the same version it may hold edits still on their way, and
  // ahead of the row it holds a save that landed after the row was read. The diagram reloads only
  // when the play it shows was replaced, so it never drops strokes the list still has. An open
  // template stays open: the plays changed around it.
  const applyServerPlays = useEffectEvent((serverPlays: readonly Play[]) => {
    const merged = serverPlays.map((serverPlay) => {
      const localPlay = plays.find((play) => play.id === serverPlay.id);
      return localPlay !== undefined && localPlay.version >= serverPlay.version
        ? localPlay
        : serverPlay;
    });
    savedOrderRef.current = merged.map((play) => play.id);
    setPlays(merged);
    if (loaded?.kind === "template") return;
    const shown = merged.find((play) => play.id === loaded?.id);
    if (shown === undefined) setLoaded(toLoaded(merged[0]));
    else if (!plays.includes(shown)) setLoaded(toLoaded(shown));
  });

  // The list on the screen is the one loaded with the page. It is read again when the Worker says
  // the order does not match (another editor added or deleted a play).
  const refreshPlays = async (): Promise<boolean> => {
    try {
      const response = await getPlaybook(playbook.id);
      applyServerPlays(response.plays);
      tagging.replace(response.tags, response.playTagIds);
      return true;
    } catch {
      return false;
    }
  };

  // Sends the order, or leaves it for the request that is out to send when it answers, so the
  // Worker gets the orders one after the other and ends on the last one.
  const saveOrder = async (playIds: readonly string[], failureNotice: string) => {
    const queue = orderQueueRef.current;
    queue.wanted = playIds;
    if (queue.isSending) return;
    queue.isSending = true;
    try {
      while (queue.wanted !== null) {
        const sending = queue.wanted;
        queue.wanted = null;
        await reorderPlays(playbook.id, { playIds: [...sending] });
        savedOrderRef.current = sending;
      }
    } catch (error) {
      queue.wanted = null;
      const isMismatch = error instanceof ApiError && error.code === "play_ids_mismatch";
      if (isMismatch && (await refreshPlays())) return;
      // The rail goes back to the order the Worker holds: it would otherwise show one that a
      // reload, another editor, and the viewers never see.
      setPlays((current) => orderedBy(current, savedOrderRef.current));
      setNotice(failureNotice);
    } finally {
      queue.isSending = false;
    }
  };

  // The records say that a diagram was drawn on, not how often: an edit is recorded the first
  // time it touches a part of a row while this editor is open.
  const recordEdit = (kind: SavedKind, id: string, changes: PlayChanges) => {
    for (const [field, part] of EDITED_PARTS) {
      const key = `${id}:${part}`;
      if (!(field in changes) || recordedEditsRef.current.has(key)) continue;
      recordedEditsRef.current.add(key);
      recordUsage({ name: `${kind}_edited`, part });
    }
  };

  const updatePlay = (playId: string, changes: PlayChanges) => {
    const current = plays.find((play) => play.id === playId);
    if (current === undefined) return;
    setPlays((list) => withRow(list, playId, changes));
    saver.scheduleSave("play", current, changes);
    recordEdit("play", playId, changes);
  };

  const updateTemplate = (templateId: string, changes: TemplateChanges) => {
    const current = templates.find((template) => template.id === templateId);
    if (current === undefined) return;
    setTemplates((list) => withRow(list, templateId, changes));
    saver.scheduleSave("template", current, changes);
    recordEdit("template", templateId, changes);
  };

  const handleDiagramChange = (kind: SavedKind, id: string, data: PlayData) => {
    if (kind === "play") updatePlay(id, { data });
    else updateTemplate(id, { data });
  };

  // A copy the Worker has just added, at the end, goes after the play it is a copy of. This runs
  // when a request answers, so it is an effect event: the order it sends is the one of the latest
  // render, with a move made while the request was out in it.
  const placeAfter = useEffectEvent((copy: Play, afterId: string, failureNotice: string) => {
    setPlays((current) => insertAfter(current, copy, afterId));
    return saveOrder(
      insertAfter(plays, copy, afterId).map((play) => play.id),
      failureNotice,
    );
  });

  // "Conflicts" in docs/design.md: the other editor's row takes the place of this play, and the
  // local copy follows it as a new play, so neither editor loses work.
  const resolveConflict = async (local: LocalCopy, server: Play) => {
    setPlays((current) => withRow(current, server.id, server));
    setLoaded((current) => (isShown(current, "play", server.id) ? toLoaded(server) : current));
    const copyTitle = copyTitleOf(local.title, PLAY_TITLE_MAX_LENGTH);
    let copy: Play;
    try {
      const copyRequest = { title: copyTitle, notes: local.notes ?? "", data: local.data };
      copy = (await createPlay(playbook.id, copyRequest)).play;
    } catch {
      setNotice(
        `Someone else saved "${server.title}" before you, and your version couldn't be saved as a copy.`,
      );
      return;
    }
    setNotice(
      `Someone else saved "${server.title}" before you. Your version was saved as "${copyTitle}".`,
    );
    await placeAfter(
      copy,
      server.id,
      `Someone else saved "${server.title}" before you. Your version was saved as "${copyTitle}" at the end of the list.`,
    );
  };

  // The new title shows at once and goes back if the Worker does not take it.
  const renameTo = (next: string) => {
    const previous = title;
    setTitle(next);
    renamePlaybook(playbook.id, { title: next }).catch(() => {
      setTitle(previous);
      setNotice(`Couldn't rename the playbook to "${next}". Try again.`);
    });
  };

  // A save found its play gone: another editor deleted it while this page still showed it. The rule
  // is the one of a conflict: the local copy is kept as a new play, so neither editor's work is
  // decided by the other. When the copy cannot be made either, the playbook itself is out of reach.
  const keepDeletedPlay = async (local: LocalCopy) => {
    // The play leaves the list before the copy is asked for: an edit typed into it meanwhile
    // would find it gone a second time and leave a second copy.
    setPlays((current) => current.filter((play) => play.id !== local.id));
    setLoaded((current) => (isShown(current, "play", local.id) ? null : current));
    const copyTitle = copyTitleOf(local.title, PLAY_TITLE_MAX_LENGTH);
    try {
      const copyRequest = { title: copyTitle, notes: local.notes ?? "", data: local.data };
      const { play: copy } = await createPlay(playbook.id, copyRequest);
      setPlays((current) => [...current, copy]);
      setLoaded((current) => current ?? toLoaded(copy));
      setNotice(`Someone else deleted "${local.title}". Your version was saved as "${copyTitle}".`);
    } catch {
      setLoaded((current) => current ?? toLoaded(plays.find((play) => play.id !== local.id)));
      setNotice(
        `"${local.title}" is no longer in this playbook, and your version couldn't be saved as a copy.`,
      );
    }
  };

  // The rule of a conflict on a play, for a template: the other editor's row takes its place, and
  // the local copy follows as a new template. Templates have no order to save, so the copy stays
  // at the end, where a new template goes.
  const resolveTemplateConflict = async (local: LocalCopy, server: PlayTemplate) => {
    setTemplates((current) => withRow(current, server.id, server));
    setLoaded((current) =>
      isShown(current, "template", server.id) ? templateToLoaded(server) : current,
    );
    const copyTitle = copyTitleOf(local.title, PLAY_TITLE_MAX_LENGTH);
    try {
      const copyRequest = { title: copyTitle, data: local.data };
      const { template: copy } = await createTemplate(playbook.id, copyRequest);
      setTemplates((current) => [...current, copy]);
      setNotice(
        `Someone else saved the template "${server.title}" before you. Your version was saved as "${copyTitle}".`,
      );
    } catch {
      setNotice(
        `Someone else saved the template "${server.title}" before you, and your version couldn't be saved as a copy.`,
      );
    }
  };

  // A save found its template gone: another editor deleted it while this page still showed it. As
  // with a play, the local copy is kept as a new template.
  const keepDeletedTemplate = async (local: LocalCopy) => {
    setTemplates((current) => current.filter((template) => template.id !== local.id));
    setLoaded((current) => (isShown(current, "template", local.id) ? null : current));
    const copyTitle = copyTitleOf(local.title, PLAY_TITLE_MAX_LENGTH);
    try {
      const copyRequest = { title: copyTitle, data: local.data };
      const { template: copy } = await createTemplate(playbook.id, copyRequest);
      setTemplates((current) => [...current, copy]);
      setLoaded((current) => current ?? templateToLoaded(copy));
      setNotice(
        `Someone else deleted the template "${local.title}". Your version was saved as "${copyTitle}".`,
      );
    } catch {
      setLoaded((current) => current ?? toLoaded(plays[0]));
      setNotice(
        `The template "${local.title}" is no longer in this playbook, and your version couldn't be saved as a copy.`,
      );
    }
  };

  // What the user opens: a row of the rail, a play or a template they add, a play they restore.
  // Opening something is going on with the work, so the offer to take the last deletion back goes.
  const open = (next: LoadedDiagram | null) => {
    setOfferedId(null);
    setLoaded(next);
    setIsListShown(false);
  };

  // A row of the list leads to its play also when that play is the open one, which `open` is not
  // asked for.
  const selectPlay = (playId: string) => {
    setIsListShown(false);
    if (isShown(loaded, "play", playId)) return;
    open(toLoaded(plays.find((play) => play.id === playId)));
  };

  const selectTemplate = (templateId: string) => {
    setIsListShown(false);
    if (isShown(loaded, "template", templateId)) return;
    const template = templates.find((other) => other.id === templateId);
    if (template !== undefined) open(templateToLoaded(template));
  };

  const addPlay = (data: StoredPlayData, start: "empty" | "template") => {
    // A new play carries no tag, so under a filter it would be added out of sight.
    setFilterTagIds([]);
    setIsAddingPlay(true);
    createPlay(playbook.id, { title: NEW_PLAY_TITLE, notes: "", data })
      .then(thenRecord({ name: "play_created", start }))
      .then(({ play }) => {
        setPlays((current) => [...current, play]);
        open(toLoaded(play));
      })
      .catch(() => setNotice("Couldn't add the play. Try again."))
      .finally(() => setIsAddingPlay(false));
  };

  const addEmptyPlay = () => addPlay(migratePlayData({}), "empty");

  // The play takes a copy of the template's diagram as the screen holds it, an edit that is still
  // on its way to the Worker included, and nothing ties the two afterwards.
  const addPlayFrom = (templateId: string) => {
    const template = templates.find((other) => other.id === templateId);
    if (template !== undefined) addPlay(template.data, "template");
  };

  // The copy is of the play as the screen holds it, an edit that is still on its way to the Worker
  // included, with its tags and hidden if the play is. It goes right after the play, where a
  // user who draws a variation of it looks for it, and is opened.
  const duplicatePlay = (playId: string) => {
    const play = plays.find((other) => other.id === playId);
    if (play === undefined) return;
    const tagIds = tagging.playTagIds[playId] ?? [];
    // A title cleared in the field is on the screen only, and the copy needs one.
    const copyTitle = copyTitleOf(
      play.title.trim() === "" ? NEW_PLAY_TITLE : play.title,
      PLAY_TITLE_MAX_LENGTH,
    );
    setIsAddingPlay(true);
    createPlay(playbook.id, {
      title: copyTitle,
      notes: play.notes,
      data: play.data,
      hidden: play.hidden,
      tagIds: [...tagIds],
    })
      .then(thenRecord({ name: "play_created", start: "copy" }))
      .then(({ play: copy }) => {
        tagging.carry(copy.id, tagIds);
        open(toLoaded(copy));
        void placeAfter(
          copy,
          playId,
          `Couldn't place "${copyTitle}" after the original, so it's at the end of the list.`,
        );
      })
      .catch(() => setNotice(`Couldn't duplicate "${play.title}". Try again.`))
      .finally(() => setIsAddingPlay(false));
  };

  const addTemplate = () => {
    setIsAddingTemplate(true);
    createTemplate(playbook.id, { title: NEW_TEMPLATE_TITLE, data: migratePlayData({}) })
      .then(({ template }) => {
        setTemplates((current) => [...current, template]);
        open(templateToLoaded(template));
      })
      .catch(() => setNotice("Couldn't add the template. Try again."))
      .finally(() => setIsAddingTemplate(false));
  };

  // The template takes a copy of the play's diagram as the screen holds it and the play's title,
  // and nothing ties the two afterwards. It is opened, where it can be renamed.
  const saveAsTemplate = (playId: string) => {
    const play = plays.find((other) => other.id === playId);
    if (play === undefined) return;
    setIsAddingTemplate(true);
    createTemplate(playbook.id, {
      // A title cleared in the field is on the screen only, and the template needs one.
      title: play.title.trim() === "" ? NEW_TEMPLATE_TITLE : play.title,
      data: play.data,
    })
      .then(({ template }) => {
        setTemplates((current) => [...current, template]);
        open(templateToLoaded(template));
      })
      .catch(() => setNotice(`Couldn't save "${play.title}" as a template. Try again.`))
      .finally(() => setIsAddingTemplate(false));
  };

  // What deleting a template does once the user has said yes. It runs after a wait, so it is an
  // effect event: the play it opens in the template's place is the first of the latest render,
  // with a save that answered while the question was up in it.
  const dropTemplate = useEffectEvent((template: PlayTemplate) => {
    setTemplates((current) => current.filter((other) => other.id !== template.id));
    if (isShown(loaded, "template", template.id)) setLoaded(toLoaded(plays[0]));
    saver.discard(template.id);
    deleteTemplate(template.id).catch((error: unknown) => {
      // Another editor deleted it first, which is what was asked for.
      if (error instanceof ApiError && error.status === 404) return;
      setNotice(
        `Couldn't delete the template "${template.title}". Reload the page to see the current list.`,
      );
    });
  });

  // A deleted template is gone for good, so this asks first, unlike deleting a play. The plays
  // that started from it are copies and stay.
  const removeTemplate = async (templateId: string) => {
    const template = templates.find((other) => other.id === templateId);
    if (template === undefined) return;
    const isConfirmed = await confirm({
      title: `Delete the template "${template.title}"?`,
      consequence: "This can't be undone.",
      action: "Delete template",
      isDestructive: true,
    });
    if (isConfirmed) dropTemplate(template);
  };

  const reorder = (playIds: readonly string[]) => {
    setPlays((current) => orderedBy(current, playIds));
    void saveOrder(playIds, "Couldn't save the new order. Try again.");
  };

  // Publishing takes what is saved, so what is still waiting is sent first. A save that fails
  // stops it, since the published version would then lack what the screen shows. So does a save
  // that met another editor's version or a deleted play: this page's version is then in a copy, and
  // the notice that says so would be left behind on the way to View. Once published, the page goes
  // to View, which is the published version; an edit made while the publish ran is saved on the
  // way (LeaveGuard). A publish that ends after the user left this playbook takes them nowhere.
  const publish = async () => {
    const settled = await saver.whenSettled();
    if (settled === "failed") {
      setNotice("Couldn't save your latest changes, so nothing was published. Try again.");
      return;
    }
    if (settled === "displaced") return;
    const published = await publisher.publish();
    if (published === null || !isMountedRef.current) return;
    await navigate(place.viewPath(playbook.id), { state: { justPublished: true } });
  };

  // Leaving the playbook ends what the user may save in it, so what is unsaved goes first. A
  // save that fails, or that met another editor's version, keeps them in the playbook with the
  // dialog closed, where the notice says what happened to their edit.
  const saveBeforeLeaving = async () => {
    const settled = await saver.whenSettled();
    if (settled === "saved") return true;
    setIsEditorsOpen(false);
    if (settled === "failed") {
      setNotice("Couldn't save your latest changes, so you're still in the playbook. Try again.");
    }
    return false;
  };

  const forgetDeleted = (playId: string) => {
    setDeletedPlays((current) => current.filter((other) => other.id !== playId));
  };

  // Deleting asks nothing: the play goes to the deleted plays, where it can be restored, and the
  // page says so with the way back, since the deleted plays are folded at the foot of the rail.
  const removePlay = (playId: string) => {
    const play = plays.find((p) => p.id === playId);
    if (play === undefined) return;
    const index = plays.indexOf(play);
    const remaining = plays.filter((p) => p.id !== playId);
    setPlays(remaining);
    if (isShown(loaded, "play", playId)) {
      setLoaded(toLoaded(remaining[index] ?? remaining[index - 1]));
    }
    // A title the field was emptied of was never saved, and a deleted play needs a name to go by.
    const deleted = {
      id: play.id,
      title: play.title.trim() === "" ? NEW_PLAY_TITLE : play.title,
      deletedAt: Date.now(),
    };
    setDeletedPlays((current) => [deleted, ...current]);
    setOfferedId(deleted.id);
    const deletion = saver
      .sendLast(playId)
      .then(() => deletePlay(playId))
      .then(
        () => true,
        (error: unknown) => {
          // Another editor deleted it first: it is among the deleted plays, which is what was asked for.
          if (error instanceof ApiError && error.status === 404) return true;
          forgetDeleted(playId);
          setNotice(`Couldn't delete "${deleted.title}". Reload the page to see the current list.`);
          return false;
        },
      )
      .finally(() => deletionsRef.current.delete(playId));
    deletionsRef.current.set(playId, deletion);
  };

  // The offer stays until the Worker has answered: a restore that fails leaves "Restore" where it
  // was, under the notice that says so.
  const restore = async (deleted: DeletedPlay) => {
    if (restoringRef.current.has(deleted.id)) return;
    restoringRef.current.add(deleted.id);
    setRestoringIds([...restoringRef.current]);
    try {
      // Asked for right after the deletion, it can be ahead of it: the Worker restores only a
      // play it has deleted, and one it could not delete has its own notice.
      const isDeleted = (await deletionsRef.current.get(deleted.id)) ?? true;
      if (!isDeleted) return;
      const { plays: serverPlays } = await restorePlay(deleted.id);
      forgetDeleted(deleted.id);
      applyServerPlays(serverPlays);
      open(toLoaded(serverPlays.find((play) => play.id === deleted.id)));
      rowToFocusRef.current = deleted.id;
    } catch {
      setNotice(`Couldn't restore "${deleted.title}". Try again.`);
    } finally {
      restoringRef.current.delete(deleted.id);
      setRestoringIds([...restoringRef.current]);
    }
  };

  const dismissOffer = () => {
    setOfferedId(null);
    rowToFocusRef.current = loaded?.id ?? null;
  };

  const removeForever = async (deleted: DeletedPlay) => {
    const isConfirmed = await confirm({
      title: `Permanently delete "${deleted.title}"?`,
      consequence: "This can't be undone.",
      action: "Delete permanently",
      isDestructive: true,
    });
    if (!isConfirmed) return;
    deletePlayForever(deleted.id)
      .then(() => forgetDeleted(deleted.id))
      .catch(() => setNotice(`Couldn't delete "${deleted.title}". Try again.`));
  };

  // Shown at once and taken back if the Worker does not take it. Hiding is not a save of the play
  // (its version stays), so it does not go through the saver.
  const setHidden = (playId: string, hidden: boolean) => {
    const withHidden = (value: boolean) => (list: readonly Play[]) =>
      withRow(list, playId, { hidden: value });
    setPlays(withHidden(hidden));
    setPlayHidden(playId, { hidden }).catch(() => {
      setPlays(withHidden(!hidden));
      setNotice(
        hidden ? "Couldn't hide the play. Try again." : "Couldn't show the play. Try again.",
      );
    });
  };

  // The switch stands with what it is about: on the open play's own bar as a segmented control,
  // and in the header as tabs while no play is open (a template, or a playbook without plays).
  const modeSwitch = (
    <ModeSwitch
      playbookId={playbook.id}
      mode="edit"
      canView={snapshot != null}
      openPlayId={openPlayId}
      notInView={notInView}
      shape={selectedPlay === null ? "tabs" : "segmented"}
    />
  );

  return (
    <>
      <AppHeader
        isCrowded
        tabs={selectedPlay === null ? modeSwitch : undefined}
        breadcrumb={
          <>
            <PlaybookTitle
              title={title}
              canRename={
                isRoleAllowed(role, "rename-playbook") && isOpenIn(place.kind, "rename-playbook")
              }
              startsRenaming={isNew}
              onRename={renameTo}
            />
            {place.isSignedIn && <PlaybookSwitcher currentId={playbook.id} />}
          </>
        }
      >
        <SaveStatus status={saver.status} onRetry={saver.retry} />
        <span className="publish-status" role="status">
          {publisher.state.status === "error" ? (
            <span className="publish-status-error">{publisher.message}</span>
          ) : (
            publisher.message
          )}
          {/* A playbook that was never published has no changes to speak of: the badge says what
              it is, which is also why View cannot be opened. */}
          {hasChanges && !publisher.isBusy && (
            <span className="status status-attention">
              {snapshot === null ? "Draft" : "Unpublished changes"}
            </span>
          )}
        </span>
        {isRoleAllowed(role, "manage-view-link") && (
          <button
            type="button"
            className="button button-small header-share"
            onClick={() => setIsShareOpen(true)}
          >
            <ShareIcon />
            Share
          </button>
        )}
        <button
          type="button"
          className="button button-small button-primary"
          // With everything published there is nothing for a publish to change.
          disabled={publisher.isBusy || (snapshot !== undefined && !hasChanges)}
          title={snapshot !== undefined && !hasChanges ? "No changes to publish" : undefined}
          onClick={() => void publish()}
        >
          Publish
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label="More actions"
          {...moreMenu.triggerProps}
        >
          <MoreIcon />
        </button>
        <div className="popover menu" {...moreMenu.popoverProps}>
          {isRoleAllowed(role, "manage-view-link") && (
            <button
              type="button"
              className="menu-item menu-item-on-phone"
              onClick={() => {
                moreMenu.close();
                setIsShareOpen(true);
              }}
            >
              Share
            </button>
          )}
          {isRoleAllowed(role, "leave-playbook") && (
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                moreMenu.close();
                setIsEditorsOpen(true);
              }}
            >
              Editors
            </button>
          )}
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              moreMenu.close();
              setIsInfoOpen(true);
            }}
          >
            Details
          </button>
        </div>
      </AppHeader>
      {isShareOpen && (
        <PlaybookSharing
          playbookId={playbook.id}
          title={title}
          onTransferred={() => {
            setIsShareOpen(false);
            onTransferred();
          }}
          onClose={() => setIsShareOpen(false)}
        />
      )}
      <EditorsDialog
        playbook={isEditorsOpen ? { id: playbook.id, title } : null}
        beforeLeave={saveBeforeLeaving}
        onLeft={() => void navigate("/playbooks", { replace: true })}
        onClose={() => setIsEditorsOpen(false)}
      />
      <InfoDialog
        playbook={playbook}
        title={title}
        role={role}
        draft={{
          plays: plays.length,
          hiddenPlays: plays.filter((play) => play.hidden).length,
          templates: templates.length,
        }}
        isOpen={isInfoOpen}
        onClose={() => setIsInfoOpen(false)}
      />
      <LeaveGuard saver={saver} />
      <main className="editor">
        {notice !== null && (
          <div className="notice notice-warn editor-notice" role="status">
            <span>{notice}</span>
            <button
              type="button"
              className="button button-small button-quiet"
              onClick={() => setNotice(null)}
            >
              Dismiss
            </button>
          </div>
        )}
        {notice === null && offered !== null && (
          <div className="notice editor-notice" role="status">
            <span id={offerMessageId}>"{offered.title}" was deleted.</span>
            <span className="notice-actions">
              {/* aria-disabled, so that the button keeps the focus while the play is on its way
                  back; `restore` takes no second press. */}
              <button
                ref={restoreButtonRef}
                type="button"
                className="button button-small"
                aria-describedby={offerMessageId}
                aria-disabled={restoringIds.includes(offered.id)}
                onClick={() => void restore(offered)}
              >
                Restore
              </button>
              <button
                type="button"
                className="button button-small button-quiet"
                onClick={dismissOffer}
              >
                Dismiss
              </button>
            </span>
          </div>
        )}
        <div ref={bodyRef} className="editor-body" data-showing={isListShown ? "list" : "play"}>
          <PlaysBar
            plays={playsUnderFilter({
              plays,
              tags: tagging.tags,
              playTagIds: tagging.playTagIds,
              filterTagIds,
            })}
            selectedPlayId={selectedPlay?.id ?? null}
            onSelect={selectPlay}
            onShowList={() => setIsListShown(true)}
          />
          <PlayRail
            plays={plays}
            tags={tagging.tags}
            playTagIds={tagging.playTagIds}
            filterTagIds={filterTagIds}
            onFilterChange={setFilterTagIds}
            selectedPlayId={selectedPlay?.id ?? null}
            onSelect={selectPlay}
            isAdding={isAddingPlay}
            onAdd={addEmptyPlay}
            onReorder={reorder}
            templates={templates}
            selectedTemplateId={selectedTemplate?.id ?? null}
            onSelectTemplate={selectTemplate}
            isAddingTemplate={isAddingTemplate}
            onAddTemplate={addTemplate}
            onNewPlayFrom={addPlayFrom}
            deletedPlays={deletedPlays}
            onRestore={(play) => void restore(play)}
            onDeleteForever={(deleted) => void removeForever(deleted)}
            onClose={() => setIsListShown(false)}
          />
          {loaded !== null && (selectedPlay !== null || selectedTemplate !== null) ? (
            // One column for a play and for a template, with the diagram in the same place in
            // both, so that going from one to the other is a load into the same Playmaker.
            <div
              className={
                selectedTemplate === null ? "play-column" : "play-column play-column-template"
              }
            >
              {selectedPlay !== null && (
                <PlayHeader
                  play={selectedPlay}
                  number={
                    selectedPlay.hidden
                      ? null
                      : plays.filter((play) => !play.hidden).indexOf(selectedPlay) + 1
                  }
                  tags={tagging.tags}
                  tagIds={tagging.playTagIds[selectedPlay.id] ?? []}
                  onChange={updatePlay}
                  onTagsChange={tagging.setTagsOfPlay}
                  tagActions={tagging.tagActions}
                  onHiddenChange={setHidden}
                  isAddingPlay={isAddingPlay}
                  onDuplicate={duplicatePlay}
                  isAddingTemplate={isAddingTemplate}
                  onSaveAsTemplate={saveAsTemplate}
                  onDelete={removePlay}
                  modeSwitch={modeSwitch}
                />
              )}
              {selectedTemplate !== null && (
                <TemplateHeader
                  template={selectedTemplate}
                  onChange={updateTemplate}
                  isAddingPlay={isAddingPlay}
                  onNewPlay={addPlayFrom}
                  onDelete={(templateId) => void removeTemplate(templateId)}
                />
              )}
              <PlayDiagram
                loaded={loaded}
                current={(selectedPlay ?? selectedTemplate)?.data ?? loaded.data}
                onChange={handleDiagramChange}
                templates={templates}
              />
              {selectedPlay !== null && (
                <PlayNotes play={selectedPlay} people={people} onChange={updatePlay} />
              )}
            </div>
          ) : (
            <div className="editor-empty">
              <div className="empty">
                <p>This playbook has no plays yet.</p>
                <button
                  type="button"
                  className="button button-small button-primary"
                  aria-label="Add play"
                  disabled={isAddingPlay}
                  onClick={addEmptyPlay}
                >
                  <PlusIcon />
                  Add
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
