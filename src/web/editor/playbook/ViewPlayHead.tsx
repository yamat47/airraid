import { type ReactNode, useState } from "react";
import type { Play } from "../../../shared/api";
import type { NumberedItem } from "../../published/types";
import { TagChip } from "../../tags/TagChip";
import { TitleField } from "./TitleField";

type ViewPlayHeadProps = {
  /** The play as it is published, with its number among the published plays. */
  readonly play: NumberedItem;
  /**
   * The play as it stands in the draft, for a user who can edit it: its title is the play's name
   * now, and is typed in place here as it is in Edit. Undefined for a user who cannot.
   */
  readonly draft: Play | undefined;
  readonly onRename: (play: Play, title: string) => void;
  /** The switch between View and Edit of this play, for a user who has both. */
  readonly modeSwitch: ReactNode;
  /** What can be done with the play as it is published. */
  readonly actions: ReactNode;
};

// An open play in View, over its diagram and its note: the play's name, then the bar of what is
// under it. The name is the play's own, whichever way the play is open, so it stands over the
// switch between the two ways and is renamed here too. What is under the bar is the published
// version, which the switch turns into the draft.
export function ViewPlayHead({ play, draft, onRename, modeSwitch, actions }: ViewPlayHeadProps) {
  const { item, number } = play;

  return (
    <>
      <div className="play-header">
        <span className="play-head-name">
          <span className="play-head-number">{number}</span>
          {draft === undefined ? (
            <h2 className="play-head-title">{item.title}</h2>
          ) : (
            // Keyed by what is saved: a rename that went through, or one that came from
            // elsewhere, starts the field over from the new name.
            <RenamableTitle key={`${draft.id}:${draft.title}`} play={draft} onRename={onRename} />
          )}
        </span>
        {item.tags.length > 0 && (
          <ul className="tag-list play-tags" aria-label="Play tags">
            {item.tags.map((tag) => (
              <li key={tag.name}>
                <TagChip tag={tag} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="play-detail-bar">
        {modeSwitch}
        <span className="play-bar-actions">{actions}</span>
      </div>
    </>
  );
}

type RenamableTitleProps = {
  readonly play: Play;
  readonly onRename: (play: Play, title: string) => void;
};

// The title as a field. Edit saves as the user types, with the rest of the play; here the name
// is the one thing that changes, so it is saved when the user leaves the field or presses Enter.
function RenamableTitle({ play, onRename }: RenamableTitleProps) {
  const [title, setTitle] = useState(play.title);

  return (
    <TitleField
      label="Play title"
      value={title}
      placeholder="Untitled play"
      onChange={setTitle}
      onCommit={() => {
        if (title !== play.title) onRename(play, title);
      }}
      onCancel={() => setTitle(play.title)}
    />
  );
}
