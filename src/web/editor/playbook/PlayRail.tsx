import type { DeletedPlay, Play } from "../../../shared/api";
import { EyeOffIcon, GripIcon, PlusIcon } from "../ui/icons";
import { DeletedPlays } from "./DeletedPlays";
import { useDragReorder } from "./useDragReorder";

type PlayRailProps = {
  readonly plays: readonly Play[];
  readonly selectedPlayId: string | null;
  readonly onSelect: (playId: string) => void;
  /** A play is being added: a second click would add a second one. */
  readonly isAdding: boolean;
  readonly onAdd: () => void;
  /** Every play id in the new order. */
  readonly onReorder: (playIds: readonly string[]) => void;
  readonly deletedPlays: readonly DeletedPlay[];
  readonly onRestore: (play: DeletedPlay) => void;
  readonly onDeleteForever: (play: DeletedPlay) => void;
};

// The plays of the playbook, in order, and the deleted ones under them. A row is a title to open
// and a handle to drag; what is done to a play (its title, hiding it, deleting it) is on the play
// itself, next to the diagram. The numbers are the ones the players see, so a hidden play, which
// is not published, has none.
export function PlayRail({
  plays,
  selectedPlayId,
  onSelect,
  isAdding,
  onAdd,
  onReorder,
  deletedPlays,
  onRestore,
  onDeleteForever,
}: PlayRailProps) {
  const reorder = useDragReorder({ ids: plays.map((play) => play.id), onReorder });
  const playsById = new Map(plays.map((play) => [play.id, play]));
  let publishedCount = 0;

  return (
    <nav className="play-rail" aria-label="Plays">
      <div className="play-rail-header">
        <h2>Plays</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Add play"
          title="Add"
          disabled={isAdding}
          onClick={onAdd}
        >
          <PlusIcon />
        </button>
      </div>
      {plays.length === 0 && <p className="muted play-rail-empty">No plays yet.</p>}
      <ol ref={reorder.listRef} className="play-list">
        {reorder.order.map((playId) => {
          const play = playsById.get(playId);
          if (play === undefined) return null;
          if (!play.hidden) publishedCount += 1;
          const isSelected = play.id === selectedPlayId;
          const className = [
            "play-item",
            isSelected ? "play-item-selected" : "",
            play.hidden ? "play-item-hidden" : "",
            play.id === reorder.draggingId ? "play-item-dragging" : "",
          ]
            .join(" ")
            .trim();
          return (
            <li key={play.id} data-row-id={play.id} className={className}>
              <button
                type="button"
                className="play-item-title"
                aria-current={isSelected ? "true" : undefined}
                onClick={() => onSelect(play.id)}
              >
                <span className="play-item-number">
                  {play.hidden ? <EyeOffIcon size={12} /> : publishedCount}
                </span>
                <span className="play-item-text">{play.title}</span>
                {play.hidden && <span className="visually-hidden">(hidden)</span>}
              </button>
              <button
                type="button"
                className="play-item-handle"
                aria-label={`Move ${play.title}`}
                title="Drag to reorder"
                {...reorder.handleProps(play.id, play.title)}
              >
                <GripIcon />
              </button>
            </li>
          );
        })}
      </ol>
      <p className="visually-hidden" role="status">
        {reorder.announcement}
      </p>
      <DeletedPlays
        deletedPlays={deletedPlays}
        onRestore={onRestore}
        onDeleteForever={onDeleteForever}
      />
    </nav>
  );
}
