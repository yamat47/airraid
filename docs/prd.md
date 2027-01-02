# AirRaid - Product Requirements Document

## 1. Background

AirRaid is a web application for American football teams in Japan. Whoever draws a team's plays gathers them into a playbook, works on it with others, and hands it to the rest of the team as a link or a PDF.

It is the "commercial software" that the PRD of [`@yamat47/playmaker`](https://github.com/yamat47/playmaker) refers to. Playmaker draws and edits one diagram and reports `PlayData` on every edit. AirRaid owns everything around that: accounts, persistence, playbooks, sharing, and printing. Playmaker stays a component and does not learn about any of them.

### 1.1 Relationship to the library

- AirRaid consumes `@yamat47/playmaker` from npm and stores the `PlayData` it receives as is
- When AirRaid needs something from the diagram layer, the library changes, not AirRaid. Working around the library here is not done
- The library's requirements stay decided by AirRaid's needs (library PRD 3.1). AirRaid does not widen the library for other consumers

## 2. Users and jobs

AirRaid does not know who is a coach and who is a player. A team may have a staff of coaches, or be run by its students, who draw the plays and run them too. What AirRaid knows is what a person may do with a playbook: edit it, or view what is published of it. It is shared as a file is shared: the people who are invited into it edit it, and anyone who has the link views it (3.4, 3.6). No screen says "coach" or "player".

This document says **user** for someone with an account, **member** for a user who is in a playbook, and **viewer** for whoever reads the published version by the view link.

### 2.1 Editors

Editors create and edit on a PC. One user owns a playbook; others join it as editors. Two jobs carry the same weight.

- **Distribute**: before a practice or a game, hand the week's plays to the team so that everyone learns their assignments. They are read on a phone, and the sheet is also printed
- **Co-edit**: several editors shape the same playbook at different times. One drafts the week's plays, another fixes the plays of their position group

### 2.2 Viewers

Viewers open a link on a phone. They need no account. They need to find a play quickly, see it large, read the note under it, and move to the next one.

### 2.3 Visitors

A visitor has heard of AirRaid, or has come by a search or an advertisement, and has no account yet. They draw plays in some tool already and hand them out somehow, so they want to know what AirRaid does that those do not, and what their team would get, before they sign in anywhere. They are as likely to be on a phone as at a desk.

### 2.4 The operator

The person who runs AirRaid answers what users write to the contact address: a user who can no longer sign in, a playbook whose owner has left, a link that someone reports. The operator has to find the account or the playbook an inquiry is about, and never has to read a playbook for it.

## 3. Scope

### 3.1 Accounts

- Sign in with Google only. There is no password and no email sending
- Owners and editors need an account. Viewing by a link does not
- A user has a **user ID**, unique across AirRaid, and a **name**. They choose both right after the first sign-in, before anything else. The user ID is not typed: the user picks one of three that AirRaid offers, each a region of an NFL team, the name of a play, and a jersey number (`seattle-mesh-12`), and can ask for three others. It stays for good, so that it tells one user from another whatever they are called. The name Google gave is only the suggestion the name starts from, and the user changes the name on their profile page
- The other members of a playbook see a user by the name and the user ID. The email address belongs to the sign-in and is shown to its owner and, on the operator's pages (3.8), to the operator. Sign-in will not stay Google only, and the user ID and the name do not depend on how a user signs in
- A user **deletes their account** themselves, on the profile page or on the screen that asks for the user ID. It happens at once and cannot be undone. A page of its own shows the playbooks they own, which go with the account, and which of them other members are in. It links each one to its sharing, where the user can make another member the owner first. They type the user ID to confirm, or the email while there is no user ID. The other members are not told, since there is no email. The plays the user drew in other users' playbooks stay

### 3.2 Screens are built around objects

The screens show the things a user works with (playbooks, plays, templates, tags, players and lines of a diagram) and put what can be done to a thing on that thing.

- A thing is created as it is and then edited. Adding a playbook, a play, or a template asks nothing: it appears, untitled, with its title ready to type
- An action sits on the object it acts on and is named without repeating the object: "Add" in the list of plays, not "Add play". Where a picture says it, there is no word
- Nothing explains the gestures in text on the screen. An empty list of playbooks offers a sample playbook to try the editor on: ten plays as a team would install them, each with its notes and its tags, two of them hidden

### 3.3 Playbooks and plays

- A playbook is an ordered list of plays with a title. The owner can change the title, and viewers see the new one at once
- A play has a title (required), a free-text note, and a `PlayData`. The note is where assignments and reminders go. It is not structured
- Plays are added, edited, renamed, reordered, and deleted inside the playbook. Edits are saved as they happen. The order is changed by dragging a play in the list
- A play is **duplicated** into the place after it. The copy has the title with "(copy)" after it, the note, the diagram, and the tags, and is hidden when the play is. Nothing ties the two afterwards
- A playbook is **duplicated** by its owner or an editor into a playbook of their own: the plays that are in it, the hidden ones too, the tags, and the templates, under the title with "(copy)" after it. The copy is shared with nobody: it has no other member, no link, and nothing published. Deleted plays are not copied
- A **deleted** playbook is kept for 30 days. Until then it is out of use: its members no longer see it, and the view link, the play links, and the invite link do not work. Its owner restores it as it was, with its members, its links, and what is published, or removes it for good before that. After 30 days it is removed
- The editor shows whether the latest edit is saved, in flight, or in conflict with another editor's save
- A user moves from one playbook to another without passing through the list, by searching their playbooks from the header
- A **deleted** play is kept for 30 days and can be restored to the place it had, or removed for good before that. After 30 days it is removed
- A **hidden** play stays in the playbook for the owner and the editors and is left out of what is published, so viewers do not see it and it is not printed
- A play says who **saved it last** and when, and the published version says who published it. The list of playbooks says of each one whether it is published. A **Details** button on the playbook, in both modes, gives what the list leaves out: the owner, when the playbook was created, and when it was published and by whom
- A playbook keeps a **record** of what was done to it, for a year: it was published, renamed, copied, deleted, or restored; a play or a template was added or deleted, a play hidden or restored; a member joined, left, was removed, or was made the owner; a link was switched on or off, replaced, or its password changed. Every entry has who did it and when. Drawing and writing are not in it, since they are saved every moment; the play says who saved it last instead. The record is on no screen: an owner who has to know what was done to a playbook asks the operator
- A playbook has **templates**: a diagram under a title, drawn in the same editor as a play, that a new play starts from. An editor puts on it what many plays share, such as a formation against a front. A play started from a template is a copy: changing or deleting the template afterwards changes no play. A play is also **saved as a template**: the template takes the play's title and a copy of its diagram, and nothing ties the two afterwards. A template is not a play of the playbook. It has no number, no notes, and no tags, and it is never published. Deleting one is for good and asks first
- A new playbook starts with two templates, a formation against a front each, which are the playbook's own to change or delete. A play with nothing on its field puts the playbook's templates in front of the field, and the field is not drawn on until the editor takes one of them or the empty field. This holds whenever the field is empty, so a play emptied later is offered the templates again
- A play carries **tags**. A tag is a name and one of eight colors, and belongs to the playbook, so its editors share one set. Tags mark what an editor wants to group by: a formation, a situation, a motion. The list of plays can be narrowed to the plays that carry every chosen tag

### 3.4 Roles

| Action | Owner | Editor |
|---|---|---|
| Edit plays, reorder, add, delete, restore, hide plays | yes | yes |
| Make, change, and delete tags, and put them on plays | yes | yes |
| Make, draw, and delete templates, and start plays from them | yes | yes |
| Publish | yes | yes |
| Read the published version, print it | yes | yes |
| View link, password, switching it off, replacing it | yes | |
| Play link of a play, switching it off | yes | |
| Invite link, remove members | yes | |
| Hand the playbook over to another member | yes | |
| Rename the playbook | yes | |
| Delete the playbook | yes | |
| Read the record of the playbook | yes | |
| Duplicate the playbook into one of their own | yes | yes |
| See who the members of the playbook are | yes | yes |
| Leave the playbook | | yes |

- A playbook has one **owner** and its **editors**, and everyone who is in it edits it. There is no role that only views: viewing takes no account and no place in the playbook, only the view link (3.6). So sharing a playbook comes to two things, giving someone the editing and handing out the link, and nobody has to be sorted into a role first
- A user joins through an invite link: they open it, sign in, are shown which playbook it is and whose, and join as an editor. The link works for seven days. The owner can switch it off before that, and removing a member switches it off too, so that they cannot come back with it
- A playbook has one owner. The owner makes another member the owner where the playbook is shared, and stays in the playbook as an editor. It takes effect at once and asks the new owner nothing; they can hand it back
- An editor leaves a playbook by themselves, from the list of its editors. The invite link stays as it is, so they can come back with it while it is on. The owner cannot leave: they hand the playbook over first, or delete it

### 3.5 View, Edit, and publishing

- Viewers see a **published snapshot**, not the working copy. Drafts never reach them
- A member has one page for a playbook: its name and what is done with the playbook (sharing, publishing) in the header, the list of its plays, and the open play. The play is open in one of two modes, chosen on the play itself. **View** is the play as a reader gets it, as it stands now, whether the viewers have it yet or not. **Edit** is where its diagram and its note are changed, saved as they are edited. The switch changes the play and nothing around it. A playbook opens on its first play in View
- Any owner or editor publishes, from that page. Publishing replaces the snapshot and the page says so, naming the next step: share the playbook, or copy the link that is already out. When the playbook holds changes the viewers have not got, the header says so
- A snapshot holds, per play, the title, the note, the tags, and an image of the diagram rendered at publish time. Hidden and deleted plays are not in it

### 3.6 Sharing

- Sharing is one dialog, opened from the page of the playbook and from its row in the list, with the two ways a playbook is shared, as a file is: **anyone with the link**, who can view, and the **editors**, who are in the playbook by name. It states what is published, so a link is not handed out for a playbook nobody can see yet
- The view link is a random token that cannot be guessed. It exists while the owner has it switched on; switching it off stops it, and switching it on again makes a new one
- The owner can put a password on the view link. A viewer enters it once per browser
- The owner can replace the view link so that the old one stops working
- The owner can also turn on a **play link** for one published play, to post it where people outside the team are. The link is unlisted, like the view link: its page opens for whoever has the address, without an account or a password, and is kept out of search engines. It shows that play as it is published (the diagram, the title, the tags, the note) and nothing else of the playbook. The page is for reading the play: besides it there is the name of the service, which leads to the landing page, and one "Share", which opens the share sheet of the reader's device. A link pasted into X, LINE, or a chat shows the play's diagram under its title. The owner turns the link off from the same place, and turning it on again makes a new one
- The view page opens without an account, on a phone, and shows the snapshot: a grid of thumbnails with titles and tags, then one play at a time with the note under it (beside it on a wide screen), with swipe to move between plays. A tap on the diagram enlarges it to the whole screen, turned to the phone's long side, so that the letters in the symbols can be read. The grid can be narrowed by tag, and a play keeps its number
- The view page says "Made with AirRaid" in a band at its foot, under the plays and under an open play, with a link to the landing page, so that the team a playbook is handed to learns what it was made with. The owner cannot remove it

### 3.7 Printing and export

- The published snapshot has a print layout: a cover with the playbook title and every play as a small diagram under its number, then one play per upright page with the title, the tags, the diagram, and the note under it. The note is set as paragraphs, an empty line between two, with the label a line starts with ("QB:") in the heavy weight
- From the second page on, a page carries the playbook title, "Made with AirRaid", and its number over the number of pages. The cover says "Made with AirRaid" under its plays, as a link to the landing page
- A member of the playbook prints it from the playbook's page, without a link. Anyone with the view link prints it from the view page
- PDF is produced by the browser's print dialog. AirRaid does not generate PDF files itself
- The diagram of one published play is saved as a PNG file from the same two places, with the play open: the diagram alone, without the title and the note, with AirRaid's mark in its lower right corner. It is what a user posts or pastes somewhere, so whoever sees it learns where it was drawn
- Each is offered with what it is a file of: the PDF among the actions of the playbook, and the PNG among those of the open play

### 3.8 The operator's pages

- The operator signs in with Google like any user. The pages open for the accounts on the operator's list, after a passphrase that is asked for again every hour. To everyone else they are an address with no page
- They list the accounts and the playbooks and find one: an account by email address, user ID, or name, a playbook by its code or by the address of one of its pages or links
- Of an account they show the name, the user ID, the email address, how it signs in, when it was created and last used, and the playbooks it is in. Of a playbook they show its members, when it was created, changed, and published, and whether its links are on
- They show nothing a user wrote into a playbook: no title, and nothing of a play, a template, or a tag. A playbook has a **code** of six letters, which its members see in their list of playbooks. A user names the playbook to the operator by it
- For an inquiry the operator can sign an account out everywhere, delete the account of a user who cannot sign in, make another member of a playbook its owner, add an editor by user ID and remove a member, switch the view link or the invite link off, and delete a playbook, which is then gone at once and not kept for 30 days
- Every one of these asks for the reason and is written to a record with who did it, when, and to what. The record is on the page of the account, on the page of the playbook, and in a log of everything, and cannot be changed
- The operator can **suspend** an account or a playbook that breaks the terms, and lift the suspension. A suspended account signs in to a page that says so and gives the contact address; it opens nothing and cannot delete itself. Its playbooks stay as they are for their other members and for viewers. A suspended playbook is read by its members and changed by none: no editing, publishing, sharing, handing over, or duplicating, and its view link, play links, and invite link do not open. A member can leave it and its owner can delete it. Its members are told on its pages that it is suspended

### 3.9 The sample

- Anyone opens the sample playbook (3.2) at a fixed address, without an account: its published version (3.6), with the print layout (3.7)
- It is the application itself over the sample's plays, not a picture of it, so what a visitor sees there is what their team would open from a link
- A visitor also edits it as its owner would (3.3), on a phone too: draws, names, tags, orders, hides, and publishes, and then sees the published version as they left it
- Nothing of a visit is stored, and no visitor sees what another did. What a visitor changes is in their own browser and is gone when they reload or leave
- The sample is not shared. The sharing dialog opens and shows what sharing is, and neither link can be turned on. The sample is not renamed, duplicated, or deleted
- The page says that it is a sample and offers the sign-in, which leads to a playbook of one's own

## 4. Non-functional requirements

- **Edit of a play**: PC browsers, the latest 2 versions of Chrome / Firefox / Safari / Edge, with a mouse, and Safari on iOS and Chrome on Android with a finger, so that a member can fix a play from a phone. A desk is still where a playbook is drawn: a phone shows one play at a time, and the field at a size that takes zooming to press
- **The other pages behind the sign-in** (the list of playbooks, a playbook with its plays in View, sharing, the profile, the invite page): the same desktop browsers plus Safari on iOS and Chrome on Android, so that a member can read a playbook and hand out its link from a phone
- **View page**: the same desktop browsers plus Safari on iOS and Chrome on Android. The view page does not load the library
- **The sample**: the browsers of the view page, and for its Edit those of Edit
- **Language**: the UI is English only
- **Data**: a playbook disappears only when its owner deletes it or their own account. The things removed without anyone asking are a deleted play and a deleted playbook, 30 days after they were deleted, and an entry of a playbook's record, a year after it was written
- **Hosting**: everything runs on Cloudflare (Workers, D1, R2) except Google sign-in

## 5. Out of scope

Deliberately left out of the first release.

- Copying a play into another playbook
- Tags and templates shared across playbooks, sorting by tag, and any library of plays across playbooks
- Starting a play from a formation or a play the library ships. A new play starts on an empty field or from a template of the playbook
- Rosters, and tracking who viewed what
- Email of any kind (magic links, invitations, notifications)
- Real-time co-editing on the same play. Two editors on the same play are told about the conflict instead
- Offline use of the view page
- A history of snapshots. Publishing overwrites the previous snapshot. The record says that a publish happened, not what was in it
- A record of who read what, and of the edits to a diagram, a title, or a note beyond who saved the play last
- Comments and annotations
- Japanese UI

## 6. Success criteria

- A user signs in, builds a playbook of 20 plays, publishes it, and sends the link, without reading instructions
- A viewer opens the link on a phone and reaches a given play within a few taps
- Two editors edit different plays of the same playbook on the same evening without losing either's work
- The print layout of a 20-play playbook comes out of the browser's print dialog as a usable PDF
