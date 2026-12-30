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

### 2.3 The operator

The person who runs Airraid answers what coaches write to the contact address: a coach who can no longer sign in, a playbook whose owner has left, a link that someone reports. The operator has to find the account or the playbook an inquiry is about, and never has to read a playbook for it.

## 3. Scope

### 3.1 Accounts

- Sign in with Google only. There is no password and no email sending
- Authors and editors need an account. Viewers do not
- A coach has a **user ID**, unique across Airraid, and a **name**. They choose both right after the first sign-in, before anything else. The user ID is not typed: the coach picks one of three that Airraid offers, each a region of an NFL team, the name of a play, and a jersey number (`seattle-mesh-12`), and can ask for three others. It stays for good, so that it tells one coach from another whatever they are called. The name Google gave is only the suggestion the name starts from, and the coach changes the name on their profile page
- The other coaches of a playbook see a coach by the name and the user ID. The email address belongs to the sign-in and is shown to its owner and, on the operator's pages (3.8), to the operator. Sign-in will not stay Google only, and the user ID and the name do not depend on how a coach signs in
- A coach **deletes their account** themselves, on the profile page or on the screen that asks for the user ID. It happens at once and cannot be undone. A page of its own shows the playbooks they own, which go with the account, and which of them other coaches are in. It links each one to its sharing, where the coach can make another coach the owner first. They type the user ID to confirm, or the email while there is no user ID. The other coaches are not told, since there is no email. The plays the coach drew in other coaches' playbooks stay

### 3.2 Screens are built around objects

The screens show the things a coach works with (playbooks, plays, templates, tags, players and lines of a diagram) and put what can be done to a thing on that thing.

- A thing is created as it is and then edited. Adding a playbook, a play, or a template asks nothing: it appears, untitled, with its title ready to type
- An action sits on the object it acts on and is named without repeating the object: "Add" in the list of plays, not "Add play". Where a picture says it, there is no word
- Nothing explains the gestures in text on the screen. An empty list of playbooks offers a sample playbook to try the editor on: ten plays as a coach would install them, each with its notes, two of them hidden

### 3.3 Playbooks and plays

- A playbook is an ordered list of plays with a title. The owner can change the title, and players see the new one at once
- A play has a title (required), a free-text note, and a `PlayData`. The note is where assignments and reminders go. It is not structured
- Plays are added, edited, renamed, reordered, and deleted inside the playbook. Edits are saved as they happen. The order is changed by dragging a play in the list
- The editor shows whether the latest edit is saved, in flight, or in conflict with another editor's save
- A coach moves from one playbook to another without passing through the list, by searching their playbooks from the header
- A **deleted** play is kept for 30 days and can be restored to the place it had, or removed for good before that. After 30 days it is removed
- A **hidden** play stays in the playbook for the coaches and is left out of what is published, so players do not see it and it is not printed
- A playbook has **templates**: a diagram under a title, drawn in the same editor as a play, that a new play starts from. A coach puts on it what many plays share, such as a formation against a front. A play started from a template is a copy: changing or deleting the template afterwards changes no play. A template is not a play of the playbook. It has no number, no notes, and no tags, and it is never published. Deleting one is for good and asks first
- A new playbook starts with two templates, a formation against a front each, which are the playbook's own to change or delete. A play with nothing on its field puts the playbook's templates in front of the field, and the field is not drawn on until the coach takes one of them or the empty field. This holds whenever the field is empty, so a play emptied later is offered the templates again
- A play carries **tags**. A tag is a name and one of eight colors, and belongs to the playbook, so its coaches share one set. Tags mark what the coach wants to group by: a formation, a situation, a motion. The list of plays can be narrowed to the plays that carry every chosen tag

### 3.4 Roles

| Action | Owner | Editor |
|---|---|---|
| Edit plays, reorder, add, delete, restore, hide plays | yes | yes |
| Make, change, and delete tags, and put them on plays | yes | yes |
| Make, draw, and delete templates, and start plays from them | yes | yes |
| Publish | yes | yes |
| Read the published version, print it | yes | yes |
| Players' link, password, switching it off, replacing it | yes | |
| Invite link, remove members | yes | |
| Hand the playbook over to an editor | yes | |
| Rename the playbook | yes | |
| Delete the playbook | yes | |

- An editor joins by opening an invite link and signing in. The owner can switch the invite link off, and removing an editor switches it off too, so that they cannot come back with it
- A playbook has one owner. The owner makes an editor the owner where the playbook is shared, and stays in the playbook as an editor. It takes effect at once and asks the new owner nothing; they can hand it back

### 3.5 View, Edit, and publishing

- Viewers see a **published snapshot**, not the working copy. Drafts never reach players
- A coach has a playbook open in one of two modes. **View** is the published snapshot as the players see it. **Edit** is the draft, saved as it is edited. A playbook opens in View; one that was never published opens in Edit, where there is something to see
- Any owner or editor publishes, from Edit. Publishing replaces the snapshot and goes to View, which then names the next step: share the playbook, or copy the link that is already out. When the draft holds changes the players have not got, both modes say so
- A snapshot holds, per play, the title, the note, the tags, and an image of the diagram rendered at publish time. Hidden and deleted plays are not in it

### 3.6 Sharing

- Sharing is one dialog, opened from View and from the row of the playbook in the list, with the two groups a playbook is shared with: **players**, who can view, and **coaches**, who can edit. It states what is published, so a link is not handed out for a playbook the players cannot see yet
- The players' link is a random token that cannot be guessed. It exists while the owner has it switched on; switching it off stops it, and switching it on again makes a new one
- The owner can put a password on the players' link. A viewer enters it once per browser
- The owner can replace the players' link so that the old one stops working
- The view page opens without an account, on a phone, and shows the snapshot: a grid of thumbnails with titles and tags, then one play at a time with the note under it, with swipe to move between plays. The grid can be narrowed by tag, and a play keeps its number

### 3.7 Printing

- The published snapshot has a print layout: a cover with the playbook title and the table of contents, then one play per page in landscape with the diagram, the title, the tags, and the note
- A coach of the playbook prints it from View, without a link. A player prints it from the view page
- PDF is produced by the browser's print dialog. Airraid does not generate PDF files itself

### 3.8 The operator's pages

- The operator signs in with Google like a coach. The pages open for the accounts on the operator's list, after a passphrase that is asked for again every hour. To everyone else they are an address with no page
- They list the accounts and the playbooks and find one: an account by email address, user ID, or name, a playbook by its code or by the address of one of its pages or links
- Of an account they show the name, the user ID, the email address, how it signs in, when it was created and last used, and the playbooks it is in. Of a playbook they show its coaches, when it was created, changed, and published, and whether its links are on
- They show nothing a coach wrote into a playbook: no title, and nothing of a play, a template, or a tag. A playbook has a **code** of six letters, which its coaches see in their list of playbooks. A coach names the playbook to the operator by it
- For an inquiry the operator can sign an account out everywhere, delete the account of a coach who cannot sign in, make another coach of a playbook its owner, add a coach by user ID and remove one, switch the players' link or the invite link off, and delete a playbook
- Every one of these asks for the reason and is written to a record with who did it, when, and to what. The record is on the page of the account, on the page of the playbook, and in a log of everything, and cannot be changed
- Suspending an account or a playbook is the next step (`docs/plans/todo.md`)

## 4. Non-functional requirements

- **Editor**: PC browsers, the latest 2 versions of Chrome / Firefox / Safari / Edge, mouse input. This follows the library, which is desktop only
- **View page**: the same desktop browsers plus Safari on iOS and Chrome on Android. The view page does not load the library, so the library's desktop restriction does not apply
- **Language**: the UI is English only
- **Data**: a playbook disappears only when its owner deletes it or their own account. The one thing removed without anyone asking is a deleted play, 30 days after it was deleted
- **Hosting**: everything runs on Cloudflare (Workers, D1, R2) except Google sign-in

## 5. Out of scope

Deliberately left out of the first release.

- Copying a play or a playbook, including forking another coach's playbook, and making a template out of a play
- Tags and templates shared across playbooks, sorting by tag, and any library of plays across playbooks
- Starting a play from a formation or a play the library ships. A new play starts on an empty field or from a template of the playbook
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
