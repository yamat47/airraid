# Airraid - Product Requirements Document

## 1. Background

Airraid is a web application for American football coaches in Japan. A coach gathers play diagrams into a playbook, works on it with other coaches, and hands it to players as a link or a PDF.

It is the "commercial software" that the PRD of [`@yamat47/playmaker`](https://github.com/yamat47/playmaker) refers to. Playmaker draws and edits one diagram and reports `PlayData` on every edit. Airraid owns everything around that: accounts, persistence, playbooks, sharing, and printing. Playmaker stays a component and does not learn about any of them.

### 1.1 Relationship to the library

- Airraid consumes `@yamat47/playmaker` from npm and stores the `PlayData` it receives as is
- When Airraid needs something from the diagram layer, the library changes, not Airraid. Working around the library here is not done
- The library's requirements stay decided by Airraid's needs (library PRD 3.1). Airraid does not widen the library for other consumers

## 2. Users and jobs

### 2.1 Coaches

Coaches create and edit on a PC. One coach owns a playbook; others join it as editors. Two jobs carry the same weight.

- **Distribute**: before a practice or a game, hand the week's plays to players and staff so that they learn their assignments. Players read on a phone, and the sheet is also printed
- **Co-edit**: several coaches shape the same playbook at different times. The offensive coordinator drafts, a position coach fixes the plays of their group

### 2.2 Players and staff

Players open a link on a phone. They have no account. They need to find a play quickly, see it large, read the note under it, and move to the next one.

## 3. Scope

### 3.1 Accounts

- Sign in with Google only. There is no password and no email sending
- Authors and editors need an account. Viewers do not

### 3.2 Playbooks and plays

- A playbook is an ordered list of plays with a title. The owner can change the title, and players see the new one at once
- A play has a title (required), a free-text note, and a `PlayData`. The note is where assignments and reminders go. It is not structured
- Plays are added, edited, renamed, reordered, and deleted inside the playbook. Edits are saved as they happen
- The editor shows whether the latest edit is saved, in flight, or in conflict with another editor's save

### 3.3 Roles

| Action | Owner | Editor |
|---|---|---|
| Edit plays, reorder, add, delete plays | yes | yes |
| Publish | yes | yes |
| View link, password, revoke and regenerate | yes | |
| Invite link, remove members | yes | |
| Rename the playbook | yes | |
| Delete the playbook | yes | |

- An editor joins by opening an invite link and signing in. The owner can revoke the invite link
- There is one owner per playbook, the user who created it

### 3.4 Publishing

- Viewers see a **published snapshot**, not the working copy. Drafts never reach players
- Any owner or editor publishes. Publishing replaces the snapshot. The editor shows that there are unpublished changes
- A snapshot holds, per play, the title, the note, and an image of the diagram rendered at publish time

### 3.5 Sharing with viewers

- Each playbook has a view link. The link is a random token that cannot be guessed
- The owner can put a password on the link. A viewer enters it once per browser
- The owner can revoke the link, or regenerate it so that the old link stops working
- The view page opens without an account, on a phone, and shows the snapshot: a grid of thumbnails with titles, then one play at a time with the note under it, with swipe to move between plays

### 3.6 Printing

- The view page has a print layout: a cover with the playbook title and the table of contents, then one play per page in landscape with the diagram, the title, and the note
- PDF is produced by the browser's print dialog. Airraid does not generate PDF files itself

## 4. Non-functional requirements

- **Editor**: PC browsers, the latest 2 versions of Chrome / Firefox / Safari / Edge, mouse input. This follows the library, which is desktop only
- **View page**: the same desktop browsers plus Safari on iOS and Chrome on Android. The view page does not load the library, so the library's desktop restriction does not apply
- **Language**: the UI is English only
- **Data**: nothing is deleted automatically. A playbook disappears only when its owner deletes it
- **Hosting**: everything runs on Cloudflare (Workers, D1, R2) except Google sign-in

## 5. Out of scope

Deliberately left out of the first release.

- Copying a play or a playbook, including forking another coach's playbook
- Tags, categories, or any playbook-wide library of plays across playbooks
- Viewer accounts, rosters, and view tracking
- Email of any kind (magic links, invitations, notifications)
- Real-time co-editing on the same play. Two editors on the same play are told about the conflict instead
- Editing on touch devices
- Offline use of the view page
- A history of snapshots. Publishing overwrites the previous snapshot
- Comments and annotations
- Japanese UI

## 6. Success criteria

- A coach signs in, builds a playbook of 20 plays, publishes it, and sends the link, without reading instructions
- A player opens the link on a phone and reaches a given play within a few taps
- Two coaches edit different plays of the same playbook on the same evening without losing either's work
- The print layout of a 20-play playbook comes out of the browser's print dialog as a usable PDF
