import type { ReactNode } from "react";
import { TAG_COLORS } from "../../../shared/tags";
import { TagChip, TagDot } from "../../tags/TagChip";
import { EyeIcon, EyeOffIcon, GripIcon, PlusIcon, TagIcon, TrashIcon } from "../ui/icons";
import "./parts.css";

const COLORS = [
  ["--color-ink", "Ink"],
  ["--color-ink-soft", "Ink, under the pointer"],
  ["--color-paper", "Paper"],
  ["--color-muted", "Muted text"],
  ["--color-rule", "Fine rule"],
  ["--color-wash", "Wash"],
  ["--color-highlight", "Highlight"],
  ["--color-danger", "Danger"],
] as const;

const SIZES = [
  ["--text-1", "A label over a group"],
  ["--text-2", "A tag, a note under a control"],
  ["--text-3", "A control, a secondary list"],
  ["--text-4", "Body text, a row"],
  ["--text-5", "The title of the thing on the screen"],
  ["--text-6", "The heading of a page"],
] as const;

function Part({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section className="parts-section">
      <h2>{title}</h2>
      <div className="parts-row">{children}</div>
    </section>
  );
}

// Every part of the application in each of its states, on one page, in development only
// (main.tsx). The stylesheet is worked on here: a part that looks right on this page looks right
// on every screen, and one that needs a rule of its own on a screen has gone its own way.
export function Parts() {
  return (
    <>
      <header className="app-header">
        <div className="app-header-path">
          <span className="app-header-brand">Airraid</span>
          <span className="app-header-separator" aria-hidden="true">
            /
          </span>
          <h1 className="header-title">Parts</h1>
        </div>
        <div className="app-header-actions">
          <span className="avatar">C</span>
        </div>
      </header>
      <main className="page parts">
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
              Regular 400, <strong>strong 600</strong>,{" "}
              <span style={{ fontWeight: "var(--weight-heavy)" }}>heavy 800</span>.
              日本語は端末の書体。
            </p>
          </div>
        </Part>

        <Part title="Buttons">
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
          <button type="button" className="button button-small button-with-icon">
            <PlusIcon />
            Add
          </button>
          <button type="button" className="button button-small button-quiet">
            Close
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
          <nav className="mode-switch" aria-label="Mode, example">
            <a href="#parts" className="mode-switch-option" aria-current="page">
              View
            </a>
            <a href="#parts" className="mode-switch-option">
              Edit
            </a>
          </nav>
          <nav className="mode-switch" aria-label="Mode before a publish, example">
            <span className="mode-switch-option mode-switch-option-off">View</span>
            <a href="#parts" className="mode-switch-option" aria-current="page">
              Edit
            </a>
          </nav>
          <span className="publish-badge">Unpublished changes</span>
          <span className="save-status save-status-ok">Saved</span>
          <span className="save-status">Saving</span>
          <span className="save-status save-status-error">Not saved</span>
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
            <label htmlFor="parts-id">User ID</label>
            <input id="parts-id" defaultValue="coach-tanaka" />
            <p className="field-hint">Lowercase letters, digits, hyphens and underscores.</p>
          </div>
          <div className="field parts-field">
            <label htmlFor="parts-taken">User ID</label>
            <input id="parts-taken" defaultValue="coach" />
            <p className="field-error">That user ID is taken.</p>
          </div>
          <div className="field parts-field">
            <label htmlFor="parts-notes">Notes</label>
            <textarea id="parts-notes" rows={3} defaultValue="Z: corner. Slot: hitch at 6." />
          </div>
        </Part>

        <Part title="Switch">
          <button
            type="button"
            role="switch"
            className="switch"
            aria-label="Off"
            aria-checked="false"
          />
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
              <TagDot key={color} color={color} />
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
        </Part>

        <Part title="Notices">
          <div className="parts-stack">
            <p className="notice">Something a coach is told.</p>
            <div className="notice notice-warn">
              <span>Edit holds changes that are not published.</span>
              <button type="button" className="button button-small button-primary">
                Publish
              </button>
            </div>
            <p className="notice notice-error">
              The playbook could not be loaded. Reload the page.
            </p>
          </div>
        </Part>

        <Part title="Rows">
          <ul className="play-list parts-list" aria-label="Plays, example">
            <li className="play-item">
              <button type="button" className="play-item-title">
                <span className="play-item-number">1</span>
                <span className="play-item-text">Inside Zone</span>
                <span className="play-item-tags">
                  <TagDot color="gray" />
                  <TagDot color="red" />
                </span>
              </button>
              <button type="button" className="play-item-handle" aria-label="Move Inside Zone">
                <GripIcon />
              </button>
            </li>
            <li className="play-item play-item-selected">
              <button type="button" className="play-item-title" aria-current="true">
                <span className="play-item-number">2</span>
                <span className="play-item-text">Mesh</span>
                <span className="play-item-tags">
                  <TagDot color="yellow" />
                  <TagDot color="green" />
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
          </ul>
        </Part>
      </main>
    </>
  );
}
