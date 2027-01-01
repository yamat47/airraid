// Where a play link leads and how it is handed on ("Play links" in docs/design.md). The owner's
// dialog and the page of the link itself both need the addresses, so they are written once.

/** The address of the page of a play link, as it is copied and posted. */
export function playLinkUrl(token: string): string {
  return new URL(`/p/${encodeURIComponent(token)}`, window.location.origin).toString();
}

/** The published diagram behind a play link. A version makes it one picture for good. */
export function playLinkDiagramUrl(token: string, version: number): string {
  return `/p/${encodeURIComponent(token)}/diagram.png?v=${version}`;
}

/** The card of a play link: what a chat or a timeline draws for it. */
export function playLinkCardUrl(token: string, version: number): string {
  return `/p/${encodeURIComponent(token)}/card.png?v=${version}`;
}

/** X's page for writing a post, with the play's title and the link in it. */
export function postOnXUrl(url: string, title: string): string {
  return `https://x.com/intent/tweet?${new URLSearchParams({ text: title, url })}`;
}

/** LINE's page for sending the link to a chat. */
export function sendOnLineUrl(url: string): string {
  return `https://social-plugins.line.me/lineit/share?${new URLSearchParams({ url })}`;
}
