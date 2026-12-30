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
- A play is **duplicated** into the place after it. The copy has the title with "(copy)" after it, the note, the diagram, and the tags, and is hidden when the play is. Nothing ties the two afterwards
- A playbook is **duplicated** by any of its coaches into a playbook of their own: the plays that are in it, the hidden ones too, the tags, and the templates, under the title with "(copy)" after it. The copy is shared with nobody: it has no other coach, no link, and nothing published. Deleted plays are not copied
- A **deleted** playbook is kept for 30 days. Until then it is out of use: its coaches no longer see it, and the players' link and the invite link do not work. Its owner restores it as it was, with its coaches, its links, and what is published, or removes it for good before that. After 30 days it is removed
- The editor shows whether the latest edit is saved, in flight, or in conflict with another editor's save
- A coach moves from one playbook to another without passing through the list, by searching their playbooks from the header
- A **deleted** play is kept for 30 days and can be restored to the place it had, or removed for good before that. After 30 days it is removed
- A **hidden** play stays in the playbook for the coaches and is left out of what is published, so players do not see it and it is not printed
- A play says which coach **saved it last** and when, and the published version says who published it. The list of playbooks says of each one whether it is published and when. An **Info** button on the playbook, in both modes, gives what the list leaves out: the owner, when the playbook was created, how many plays and templates it holds, its coaches by role, and when it was published and by whom
- A playbook keeps a **record** of what was done to it, for a year: it was published, renamed, copied, deleted, or restored; a play or a template was added or deleted, a play hidden or restored; a coach joined, left, was removed, was given another role, or was made the owner; a link was switched on or off, replaced, or its password changed. Every entry has who did it and when. Drawing and writing are not in it, since they are saved every moment; the play says who saved it last instead. Only the owner reads the record, in Info
- A playbook has **templates**: a diagram under a title, drawn in the same editor as a play, that a new play starts from. A coach puts on it what many plays share, such as a formation against a front. A play started from a template is a copy: changing or deleting the template afterwards changes no play. A play is also **saved as a template**: the template takes the play's title and a copy of its diagram, and nothing ties the two afterwards. A template is not a play of the playbook. It has no number, no notes, and no tags, and it is never published. Deleting one is for good and asks first
- A new playbook starts with two templates, a formation against a front each, which are the playbook's own to change or delete. A play with nothing on its field puts the playbook's templates in front of the field, and the field is not drawn on until the coach takes one of them or the empty field. This holds whenever the field is empty, so a play emptied later is offered the templates again
- A play carries **tags**. A tag is a name and one of eight colors, and belongs to the playbook, so its coaches share one set. Tags mark what the coach wants to group by: a formation, a situation, a motion. The list of plays can be narrowed to the plays that carry every chosen tag

### 3.4 Roles

| Action | Owner | Editor | Viewer |
|---|---|---|---|
| Edit plays, reorder, add, delete, restore, hide plays | yes | yes | |
| Make, change, and delete tags, and put them on plays | yes | yes | |
| Make, draw, and delete templates, and start plays from them | yes | yes | |
| Publish | yes | yes | |
| Read the plays as they are saved, the hidden ones too | yes | yes | |
| Read the published version, print it | yes | yes | yes |
| Players' link, password, switching it off, replacing it | yes | | |
| Invite link, remove members, make a coach an editor or a viewer | yes | | |
| Hand the playbook over to another coach | yes | | |
| Rename the playbook | yes | | |
| Delete the playbook | yes | | |
| Read the record of the playbook | yes | | |
| Duplicate the playbook into one of their own | yes | yes | |
| See who the coaches of the playbook are | yes | yes | yes |
| Leave the playbook | | yes | yes |

- A **viewer** is a coach who reads what is published of the playbook and nothing else: not the plays as the editors have them, the hidden ones, or the templates. What a viewer has over a player with the link is a place among the coaches: the owner sees them by name, makes them an editor, or takes them out, and no password or link is passed around. The owner makes an editor a viewer and a viewer an editor where the playbook is shared. A viewer takes no copy of the playbook

- A coach joins through an invite link: they open it, sign in, are shown which playbook it is, whose, and whether they join as an editor or a viewer, and join. The owner decides which of the two the link gives; it gives editors until the owner changes it. The link works for seven days. The owner can switch it off before that, and removing a coach switches it off too, so that they cannot come back with it
- A playbook has one owner. The owner makes another coach the owner where the playbook is shared, and stays in the playbook as an editor. It takes effect at once and asks the new owner nothing; they can hand it back
- An editor or a viewer leaves a playbook by themselves, from the list of its coaches. The invite link stays as it is, so they can come back with it while it is on. The owner cannot leave: they hand the playbook over first, or delete it

### 3.5 View, Edit, and publishing

- Viewers see a **published snapshot**, not the working copy. Drafts never reach players
- A coach has a playbook open in one of two modes. **View** is the published snapshot as the players see it. **Edit** is the draft, saved as it is edited. A playbook opens in View; one that was never published opens in Edit, where there is something to see
- Any owner or editor publishes, from Edit. Publishing replaces the snapshot and goes to View, which then names the next step: share the playbook, or copy the link that is already out. When the draft holds changes the players have not got, both modes say so
- A snapshot holds, per play, the title, the note, the tags, and an image of the diagram rendered at publish time. Hidden and deleted plays are not in it

### 3.6 Sharing

- Sharing is one dialog, opened from View, from Edit, and from the row of the playbook in the list, with the two groups a playbook is shared with: **players**, who can view, and **coaches**, who can edit. It states what is published, so a link is not handed out for a playbook the players cannot see yet
- The players' link is a random token that cannot be guessed. It exists while the owner has it switched on; switching it off stops it, and switching it on again makes a new one
- The owner can put a password on the players' link. A viewer enters it once per browser
- The owner can replace the players' link so that the old one stops working
- The view page opens without an account, on a phone, and shows the snapshot: a grid of thumbnails with titles and tags, then one play at a time with the note under it (beside it on a wide screen), with swipe to move between plays. A tap on the diagram enlarges it to the whole screen, turned to the phone's long side, so that the letters in the symbols can be read. The grid can be narrowed by tag, and a play keeps its number

### 3.7 Printing

- The published snapshot has a print layout: a cover with the playbook title and every play as a small diagram under its number, then one play per upright page with the title, the tags, the diagram, and the note under it. The note is set as paragraphs, an empty line between two, with the label a line starts with ("QB:") in the heavy weight
- From the second page on, a page carries the playbook title and its number over the number of pages
- A coach of the playbook prints it from View, without a link. A player prints it from the view page
- PDF is produced by the browser's print dialog. Airraid does not generate PDF files itself

### 3.8 The operator's pages

- The operator signs in with Google like a coach. The pages open for the accounts on the operator's list, after a passphrase that is asked for again every hour. To everyone else they are an address with no page
- They list the accounts and the playbooks and find one: an account by email address, user ID, or name, a playbook by its code or by the address of one of its pages or links
- Of an account they show the name, the user ID, the email address, how it signs in, when it was created and last used, and the playbooks it is in. Of a playbook they show its coaches, when it was created, changed, and published, and whether its links are on
- They show nothing a coach wrote into a playbook: no title, and nothing of a play, a template, or a tag. A playbook has a **code** of six letters, which its coaches see in their list of playbooks. A coach names the playbook to the operator by it
- For an inquiry the operator can sign an account out everywhere, delete the account of a coach who cannot sign in, make another coach of a playbook its owner, add a coach by user ID and remove one, switch the players' link or the invite link off, and delete a playbook, which is then gone at once and not kept for 30 days
- Every one of these asks for the reason and is written to a record with who did it, when, and to what. The record is on the page of the account, on the page of the playbook, and in a log of everything, and cannot be changed
- The operator can **suspend** an account or a playbook that breaks the terms, and lift the suspension. A suspended account signs in to a page that says so and gives the contact address; it opens nothing and cannot delete itself. Its playbooks stay as they are for their other coaches and the players. A suspended playbook is read by its coaches and changed by none: no editing, publishing, sharing, handing over, or duplicating, and its players' link and invite link do not open. A coach can leave it and its owner can delete it. Its coaches are told on its pages that it is suspended

## 4. Non-functional requirements

- **Edit**: PC browsers, the latest 2 versions of Chrome / Firefox / Safari / Edge, mouse input. This follows the library, which is desktop only
- **The coach's other pages** (the list of playbooks, View, sharing, the profile, the invite page): the same desktop browsers plus Safari on iOS and Chrome on Android, so that a coach can read a playbook and hand out its link from a phone
- **View page**: the same desktop browsers plus Safari on iOS and Chrome on Android. The view page does not load the library, so the library's desktop restriction does not apply
- **Language**: the UI is English only
- **Data**: a playbook disappears only when its owner deletes it or their own account. The things removed without anyone asking are a deleted play and a deleted playbook, 30 days after they were deleted, and an entry of a playbook's record, a year after it was written
- **Hosting**: everything runs on Cloudflare (Workers, D1, R2) except Google sign-in

## 5. Out of scope

Deliberately left out of the first release.

- Copying a play into another playbook
- Tags and templates shared across playbooks, sorting by tag, and any library of plays across playbooks
- Starting a play from a formation or a play the library ships. A new play starts on an empty field or from a template of the playbook
- Viewer accounts, rosters, and view tracking
- Email of any kind (magic links, invitations, notifications)
- Real-time co-editing on the same play. Two editors on the same play are told about the conflict instead
- Editing on touch devices
- Offline use of the view page
- A history of snapshots. Publishing overwrites the previous snapshot. The record says that a publish happened, not what was in it
- A record of who read what, and of the edits to a diagram, a title, or a note beyond who saved the play last
- Comments and annotations
- Japanese UI

## 6. Success criteria

- A coach signs in, builds a playbook of 20 plays, publishes it, and sends the link, without reading instructions
- A player opens the link on a phone and reaches a given play within a few taps
- Two coaches edit different plays of the same playbook on the same evening without losing either's work
- The print layout of a 20-play playbook comes out of the browser's print dialog as a usable PDF
