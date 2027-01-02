import { type ReactNode, useState } from "react";
import { TAG_COLORS, type TagColor } from "../../../shared/tags";
import { TagChip, TagSquare } from "../../tags/TagChip";
import { ModeSwitch } from "../playbook/ModeSwitch";
import { SaveStatus } from "../playbook/SaveStatus";
import { TagColors } from "../playbook/TagPicker";
import { HandleChoices } from "../profile/HandleChoices";
import { FailureNotice } from "../ui/FailureNotice";
import { GoogleSignInButton } from "../ui/GoogleSignInButton";
import { EyeIcon, EyeOffIcon, GripIcon, PlusIcon, TagIcon, TrashIcon } from "../ui/icons";
import "./parts.css";

const COLORS = [
  ["--color-text", "Text"],
  ["--color-text-muted", "Muted text"],
  ["--color-surface", "Surface"],
  ["--color-ground", "Ground"],
  ["--color-hover", "Under the pointer"],
  ["--color-border", "Border"],
  ["--color-selected", "Selected"],
  ["--color-border-muted", "Border inside a panel"],
  ["--color-control", "Ground of a button"],
  ["--color-accent", "Accent"],
  ["--color-attention", "Attention"],
  ["--color-danger", "Danger"],
  ["--color-danger-soft", "Danger, soft"],
] as const;

const SIZES = [
  ["--text-1", "A label over a group"],
  ["--text-2", "A tag, a note under a control"],
  ["--text-3", "A control, a secondary list"],
  ["--text-4", "Body text, a row"],
  ["--text-5", "The title of the thing on the screen"],
  ["--text-6", "The heading of a page"],
] as const;

const PARTS_HANDLES = ["seattle-mesh-12", "denver-waggle-80", "chicago-power-7"] as const;

const SAVE_STATUSES = ["pending", "saving", "saved", "conflict", "error"] as const;

function Part({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section className="parts-section">
      <h2>{title}</h2>
      <div className="parts-row">{children}</div>
    </section>
  );
}

// The parts that can be shown without opening anything, side by side and in the states a screen
// seldom happens to be in, on one page, in development only (main.tsx). The stylesheets are
// worked on here before a part is looked at on the screens that use it. Where a part is a
// component it is rendered, not copied: the mode switch, the save status, the colors of a tag,
// the user IDs to choose from.
// What opens over a page (a menu, the tag picker, the Share dialog) is looked at where it opens.
export function Parts() {
  const [tagColor, setTagColor] = useState<TagColor>("yellow");
  const [handle, setHandle] = useState<string | null>("denver-waggle-80");

  return (
    <>
      <header className="app-header">
        <div className="app-header-path">
          <span className="app-header-brand">AirRaid</span>
          <span className="app-header-separator" aria-hidden="true">
            /
          </span>
          <h1 className="header-title">Parts</h1>
        </div>
        <div className="app-header-actions">
          <span className="avatar">C</span>
        </div>
      </header>
      <main className="page">
        <Part title="Color">
          {COLORS.map(([token, name]) => (
            <div key={token} className="parts-swatch">
              <span className="parts-swatch-color" style={{ background: `var(${token})` }} />
              <span>{name}</span>
              <code>{token}</code>
            </div>
          ))}
        </Part>

        <Part title="Type">
          <div className="parts-stack">
            {SIZES.map(([token, use]) => (
              <p key={token} className="parts-type" style={{ fontSize: `var(${token})` }}>
                {use} <code>{token}</code>
              </p>
            ))}
            <p className="parts-type">
              Regular 400, <span style={{ fontWeight: "var(--weight-medium)" }}>medium 500</span>,{" "}
              <strong>strong 600</strong>. 日本語は Noto Sans JP。
            </p>
          </div>
        </Part>

        <Part title="Buttons">
          <GoogleSignInButton size="large" onClick={() => {}} />
          <button type="button" className="button button-large button-primary">
            Main action of a page
          </button>
          <button type="button" className="button button-primary">
            Main action
          </button>
          <button type="button" className="button">
            Action
          </button>
          <button type="button" className="button" disabled>
            Unavailable
          </button>
          <button type="button" className="button button-small button-primary">
            Publish
          </button>
          <button type="button" className="button button-small">
            Share
          </button>
          <button type="button" className="button button-small">
            <PlusIcon />
            Add
          </button>
          <button type="button" className="button button-small button-quiet">
            Close
          </button>
          <button type="button" className="button button-small button-danger">
            Delete account
          </button>
          <button type="button" className="button button-small" disabled>
            Unavailable
          </button>
          <button type="button" className="button button-tiny">
            Restore
          </button>
          <button type="button" className="link-button">
            A link inside a sentence
          </button>
        </Part>

        <Part title="Mode and status">
          <ModeSwitch playbookId="parts" mode="view" canView openPlayId={null} shape="tabs" />
          <ModeSwitch
            playbookId="parts"
            mode="edit"
            canView={false}
            openPlayId={null}
            shape="tabs"
          />
          <ModeSwitch playbookId="parts" mode="view" canView openPlayId="parts" shape="segmented" />
          <ModeSwitch
            playbookId="parts"
            mode="edit"
            canView={false}
            openPlayId="parts"
            shape="segmented"
          />
          <span className="status status-attention">Unpublished changes</span>
          {SAVE_STATUSES.map((status) => (
            <SaveStatus key={status} status={status} onRetry={() => {}} />
          ))}
        </Part>

        <Part title="Icon buttons">
          <button type="button" className="icon-button" aria-label="Tags">
            <TagIcon />
          </button>
          <button type="button" className="icon-button" aria-label="Hidden" aria-pressed="false">
            <EyeIcon />
          </button>
          <button type="button" className="icon-button" aria-label="Hidden" aria-pressed="true">
            <EyeOffIcon />
          </button>
          <button type="button" className="icon-button icon-button-danger" aria-label="Delete">
            <TrashIcon />
          </button>
          <button type="button" className="icon-button" aria-label="Unavailable" disabled>
            <PlusIcon />
          </button>
        </Part>

        <Part title="Fields">
          <div className="field parts-field">
            <label htmlFor="parts-password">Password</label>
            <input id="parts-password" defaultValue="fourth-down" />
            <p className="field-hint">Viewers type it once on each device.</p>
          </div>
          <div className="field parts-field">
            <label htmlFor="parts-confirm">User ID</label>
            <input id="parts-confirm" defaultValue="seattle" />
            <p className="field-error">That isn't your user ID.</p>
          </div>
          <div className="field parts-field">
            <label htmlFor="parts-notes">Notes</label>
            <textarea id="parts-notes" rows={3} defaultValue="Z: corner. Slot: hitch at 6." />
          </div>
        </Part>

        <Part title="Choices">
          <div className="parts-field">
            <HandleChoices
              suggestions={{ status: "ready", handles: PARTS_HANDLES }}
              chosen={handle}
              onChoose={setHandle}
              onShuffle={() => setHandle(null)}
            />
          </div>
          <div className="parts-field">
            <HandleChoices
              suggestions={{ status: "loading" }}
              chosen={null}
              onChoose={setHandle}
              onShuffle={() => setHandle(null)}
            />
          </div>
          <div className="parts-field">
            <HandleChoices
              suggestions={{ status: "failed" }}
              chosen={null}
              onChoose={setHandle}
              onShuffle={() => setHandle(null)}
            />
          </div>
        </Part>

        <Part title="Switch">
          <span className="switch-state">Link off</span>
          <button
            type="button"
            role="switch"
            className="switch"
            aria-label="Off"
            aria-checked="false"
          />
          <span className="switch-state">Link on</span>
          <button
            type="button"
            role="switch"
            className="switch"
            aria-label="On"
            aria-checked="true"
          />
          <button
            type="button"
            role="switch"
            className="switch"
            aria-label="Unavailable"
            aria-checked="false"
            disabled
          />
        </Part>

        <Part title="Tags">
          {TAG_COLORS.map((color) => (
            <TagChip key={color} tag={{ name: color, color }} />
          ))}
          <span className="play-item-tags">
            {TAG_COLORS.map((color) => (
              <TagSquare key={color} color={color} />
            ))}
          </span>
          <button
            type="button"
            className="tag tag-toggle"
            data-tag-color="yellow"
            aria-pressed="false"
          >
            Pass
          </button>
          <button
            type="button"
            className="tag tag-toggle"
            data-tag-color="yellow"
            aria-pressed="true"
          >
            Pass
          </button>
          <button
            type="button"
            className="tag tag-toggle"
            data-tag-color="gray"
            aria-pressed="true"
          >
            Run
          </button>
          <TagColors chosen={tagColor} onChoose={setTagColor} />
        </Part>

        <Part title="Notices">
          <div className="parts-stack">
            <p className="notice">Something the user is told.</p>
            <div className="notice notice-warn">
              <span>There are unpublished changes in Edit.</span>
              <button type="button" className="button button-small">
                Publish
              </button>
            </div>
            <div className="notice notice-warn">
              <span>
                Someone else saved "Mesh" before you. Your version was saved as "Mesh (copy)".
              </span>
              <button type="button" className="button button-small button-quiet">
                Dismiss
              </button>
            </div>
            <div className="notice">
              <span>"Mesh" was deleted.</span>
              <span className="notice-actions">
                <button type="button" className="button button-small">
                  Restore
                </button>
                <button type="button" className="button button-small button-quiet">
                  Dismiss
                </button>
              </span>
            </div>
            <p className="notice notice-error">Couldn't load the playbook. Reload the page.</p>
            <FailureNotice
              message={'Couldn\'t delete "Week 3 install". Try again.'}
              onDismiss={() => {}}
            />
            <div className="empty">
              <p>No playbooks yet.</p>
            </div>
          </div>
        </Part>

        <Part title="Rows">
          <ul className="play-list parts-list" aria-label="Plays, example">
            <li className="play-item">
              <button type="button" className="play-item-title">
                <span className="play-item-number">1</span>
                <span className="play-item-text">Gun Doubles Wing Rt - Split Zone Bubble</span>
                <span className="play-item-tags">
                  <TagSquare color="gray" />
                  <TagSquare color="red" />
                </span>
              </button>
              <button
                type="button"
                className="play-item-handle"
                aria-label="Move Gun Doubles Wing Rt - Split Zone Bubble"
              >
                <GripIcon />
              </button>
            </li>
            <li className="play-item play-item-selected">
              <button type="button" className="play-item-title" aria-current="true">
                <span className="play-item-number">2</span>
                <span className="play-item-text">Mesh</span>
                <span className="play-item-tags">
                  <TagSquare color="yellow" />
                  <TagSquare color="green" />
                </span>
              </button>
              <button type="button" className="play-item-handle" aria-label="Move Mesh">
                <GripIcon />
              </button>
            </li>
            <li className="play-item play-item-hidden">
              <button type="button" className="play-item-title">
                <span className="play-item-number">
                  <EyeOffIcon size={12} />
                </span>
                <span className="play-item-text">PA Boot (Sail)</span>
              </button>
              <button type="button" className="play-item-handle" aria-label="Move PA Boot (Sail)">
                <GripIcon />
              </button>
            </li>
            <li className="play-item play-item-selected play-item-hidden">
              <button type="button" className="play-item-title" aria-current="true">
                <span className="play-item-number">
                  <EyeOffIcon size={12} />
                </span>
                <span className="play-item-text">Wrinkle</span>
              </button>
              <button type="button" className="play-item-handle" aria-label="Move Wrinkle">
                <GripIcon />
              </button>
            </li>
          </ul>
        </Part>
      </main>
    </>
  );
}
