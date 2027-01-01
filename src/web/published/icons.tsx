import type { ReactNode } from "react";

// The icons of the published playbook's own controls, on a 16 px grid in the current text color.
// Every one is decoration: the control around it carries the name.

function Icon({ children }: { readonly children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function ChevronLeftIcon() {
  return (
    <Icon>
      <path d="M9.75 3.5 5.25 8l4.5 4.5" />
    </Icon>
  );
}

export function ChevronRightIcon() {
  return (
    <Icon>
      <path d="M6.25 3.5 10.75 8l-4.5 4.5" />
    </Icon>
  );
}

// Two links of a chain.
export function LinkIcon() {
  return (
    <Icon>
      <path d="M6.75 9.25a3 3 0 0 0 4.24 0l2.13-2.13a3 3 0 0 0-4.24-4.24l-.88.88" />
      <path d="M9.25 6.75a3 3 0 0 0-4.24 0L2.88 8.88a3 3 0 0 0 4.24 4.24l.88-.88" />
    </Icon>
  );
}

// An arrow down into a tray: a file to keep.
export function DownloadIcon() {
  return (
    <Icon>
      <path d="M8 2.5v7.75M4.75 7.25 8 10.5l3.25-3.25M2.75 13.5h10.5" />
    </Icon>
  );
}

// A person and a plus: the people a playbook is shared with.
export function ShareIcon() {
  return (
    <Icon>
      <path d="M6 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM1.75 13.5a4.25 4.25 0 0 1 8.5 0M12.25 5v4.5M10 7.25h4.5" />
    </Icon>
  );
}

export function KebabIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
      <circle cx="3" cy="8" r="1.4" />
      <circle cx="8" cy="8" r="1.4" />
      <circle cx="13" cy="8" r="1.4" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <Icon>
      <path d="M3.75 3.75l8.5 8.5M12.25 3.75l-8.5 8.5" />
    </Icon>
  );
}
