import { devices, expect, type Page, test } from "@playwright/test";
import { readOperatorVars, signInAs } from "./support/session";

// The whole product once, as PRD 6 describes it: a user builds and publishes a playbook and
// sends the link; a viewer opens it on another browser without an account, reads a play, and
// the print layout is there for the PDF. Everything below this (the API, authorization, the
// unlock route) is covered by the Worker tests; this flow checks that the screens join up.

const SHARED_PLAYBOOK_TITLE = "Two-minute drill";
// What the second user calls their copy of the shared playbook.
const COPIED_PLAYBOOK_TITLE = "Four-minute offense";
const PLAYBOOK_TITLE = "Week 1 at Riverside";
// The first play keeps the title it is created with.
const FIRST_PLAY_TITLE = "Untitled play";
const SECOND_PLAY_TITLE = "Smash";
// Two paragraphs: the empty line between them is what a reader gets as the space between two.
const SECOND_PLAY_NOTES = "Z: corner at 12\n\nF: hitch, sit against zone";
const TAG = "3rd down";
// A play the user keeps to themselves: in the playbook, hidden from what is published.
const HIDDEN_PLAY_TITLE = "Wrinkle for the rematch";
const TEMPLATE_TITLE = "Trips right";
// One of the templates a new playbook starts with.
const STARTER_TEMPLATE_TITLE = "21 I Pro Rt vs. 4-3 Over";
// The first play of the sample playbook.
const SAMPLE_FIRST_PLAY_TITLE = "Gun Trey Rt - Zone Read Slant";
const PASSWORD = "fourth-down";

async function waitForSave(page: Page) {
  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
}

// A confirmation is a dialog of the application's own, named by its question, with the action's
// verb on the button that goes ahead.
async function confirm(page: Page, question: string, action: string) {
  await page
    .getByRole("dialog", { name: question })
    .getByRole("button", { name: action, exact: true })
    .click();
}

// What can be done with a playbook from its row of the list is behind the row's "More actions"
// button.
async function chooseFromRowMenu(page: Page, title: string, action: string) {
  await page.getByRole("button", { name: `More actions for ${title}` }).click();
  await page.getByRole("button", { name: action, exact: true }).click();
}

// What the header of an open playbook offers besides Share and Publish is behind its "More
// actions" button.
async function openHeaderMenu(page: Page) {
  await page.getByRole("button", { name: "More actions", exact: true }).click();
}

test("a user publishes a playbook and a viewer opens it on a phone and on paper", async ({
  page,
  browser,
}) => {
  await signInAs(page.context(), "Sam");
  // The pages ask and report in the page itself, so a dialog of the browser's own is a mistake
  // to read, not something to click away.
  page.on("dialog", (dialog) => {
    throw new Error(`unexpected ${dialog.type()}: ${dialog.message()}`);
  });
  const rail = page.getByRole("navigation", { name: "Plays" });
  let userHandle = "";
  let sharedPlaybookId = "";
  // The page of the user the shared playbook was handed to, who is its owner at the end.
  let sharedOwnerPage: Page | null = null;

  await test.step("choose a user ID after the first sign-in", async () => {
    await page.goto("/playbooks");
    // The user IDs on offer differ from run to run, so the one taken is read from the screen.
    // Until one is chosen, Continue cannot be pressed and says what it waits for.
    const choice = page.getByRole("radio").first();
    await expect(page.getByText("Choose a user ID to continue.")).toBeVisible();
    await choice.check();
    userHandle = await choice.inputValue();
    await page.getByLabel("Name").fill("Sam Riverside");
    // The terms are agreed to on the same screen, by a box that Continue waits for as well.
    await expect(page.getByText("Agree to the terms to continue.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
    await page.getByRole("checkbox", { name: /^I agree to the terms of use/ }).check();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "Playbooks", exact: true })).toBeVisible();
    // The tab names the page that is on the screen, not the one that was there before it.
    await expect(page).toHaveTitle("Playbooks - AirRaid");
  });

  await test.step("create a playbook with two plays and publish it", async () => {
    // The playbook is created as it is, and its title is the first thing to type.
    await page.getByRole("button", { name: "New playbook" }).click();
    await page.getByLabel("Playbook title").fill(PLAYBOOK_TITLE);
    await page.getByLabel("Playbook title").press("Enter");
    await expect(page.getByRole("heading", { name: PLAYBOOK_TITLE })).toBeVisible();

    // A play with nothing on its field offers the templates the playbook started with, in front
    // of the diagram. The first play takes one: an edit like a stroke, so it is read where it
    // leaves for the Worker, as the eleven players of each side.
    const offer = page.getByRole("region", { name: "Start from a template" });
    await rail.getByRole("button", { name: "Add play" }).click();
    await expect(rail.getByRole("button", { name: `1 ${FIRST_PLAY_TITLE}` })).toBeVisible();
    const applied = page.waitForRequest(
      (request) => request.method() === "PATCH" && request.url().includes("/api/plays/"),
    );
    await offer.getByRole("button", { name: STARTER_TEMPLATE_TITLE }).click();
    expect((await applied).postDataJSON().data.players).toHaveLength(22);
    await expect(offer).toBeHidden();
    // The focus is on the diagram, so Undo from the keyboard would take the template off.
    await expect(page.locator("canvas.playmaker-canvas")).toBeFocused();

    // The second play takes the empty field, which keeps the way back to the templates.
    await rail.getByRole("button", { name: "Add play" }).click();
    await expect(rail.getByRole("button", { name: `2 ${FIRST_PLAY_TITLE}` })).toBeVisible();
    await offer.getByRole("button", { name: "start with a blank field" }).click();
    await expect(offer).toBeHidden();
    await expect(page.getByRole("button", { name: "Start from a template" })).toBeVisible();

    await expect(page.getByLabel("Play title")).toHaveValue(FIRST_PLAY_TITLE);
    await page.getByLabel("Play title").fill(SECOND_PLAY_TITLE);
    await page.getByLabel("Notes", { exact: true }).fill(SECOND_PLAY_NOTES);
    await expect(rail.getByRole("button", { name: `2 ${SECOND_PLAY_TITLE}` })).toBeVisible();
    await waitForSave(page);

    // The notes stand beside the diagram until the user puts them under it. The move is not a
    // mode: what was typed is in the field, which is typed in again at the end of the flow.
    await expect(page.getByRole("button", { name: "Notes beside the diagram" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.getByRole("button", { name: "Notes below the diagram" }).click();
    await expect(page.getByLabel("Notes", { exact: true })).toHaveValue(SECOND_PLAY_NOTES);

    // A tag is made where it is used, on the play, and goes on that play.
    await page.getByRole("button", { name: "Tags", exact: true }).click();
    await page.getByLabel("Find or create a tag").fill(TAG);
    await page.getByLabel("Find or create a tag").press("Enter");
    await expect(page.getByRole("list", { name: "Play tags" })).toHaveText(TAG);
    await page.keyboard.press("Escape");

    // The handle of a row moves it with the arrow keys as well as by dragging.
    await rail.getByRole("button", { name: `Move ${SECOND_PLAY_TITLE}` }).press("ArrowUp");
    await expect(rail.getByRole("button", { name: `1 ${SECOND_PLAY_TITLE}` })).toBeVisible();
    await rail.getByRole("button", { name: `Move ${SECOND_PLAY_TITLE}` }).press("ArrowDown");
    await expect(rail.getByRole("button", { name: `2 ${SECOND_PLAY_TITLE}` })).toBeVisible();

    // A template is drawn in the same editor and is no play of the playbook: it has no number,
    // and the third play starts from it.
    await rail.getByRole("button", { name: "Add template" }).click();
    await page.getByLabel("Template title").fill(TEMPLATE_TITLE);
    await expect(rail.getByRole("button", { name: TEMPLATE_TITLE, exact: true })).toBeVisible();
    // One player on the template tells a play that took its diagram from one on an empty field.
    // The diagram is a canvas, which has no role or label to be found by, and what is drawn on it
    // cannot be read back from the page, so the copy is read where it leaves for the Worker.
    await page.getByRole("button", { name: "Player", exact: true }).click();
    await page.locator("canvas.playmaker-canvas").click({ position: { x: 300, y: 200 } });
    await waitForSave(page);
    const added = page.waitForRequest(
      (request) => request.method() === "POST" && request.url().endsWith("/plays"),
    );
    await rail.getByRole("button", { name: `New play from ${TEMPLATE_TITLE}` }).click();
    expect((await added).postDataJSON()).toMatchObject({ data: { players: [expect.anything()] } });
    await expect(rail.getByRole("button", { name: `3 ${FIRST_PLAY_TITLE}` })).toBeVisible();

    // The third play is deleted, which asks nothing: the page says so and offers the way back.
    // Deleted again, it comes back from the deleted plays.
    await page.getByLabel("Play title").fill(HIDDEN_PLAY_TITLE);
    await waitForSave(page);
    await page.getByRole("button", { name: "Delete play" }).click();
    const deleted = page
      .getByRole("status")
      .filter({ hasText: `"${HIDDEN_PLAY_TITLE}" was deleted.` });
    await deleted.getByRole("button", { name: "Restore" }).click();
    await expect(rail.getByRole("button", { name: `3 ${HIDDEN_PLAY_TITLE}` })).toBeVisible();
    await expect(deleted).toBeHidden();
    await page.getByRole("button", { name: "Delete play" }).click();
    await deleted.getByRole("button", { name: "Dismiss" }).click();
    await expect(deleted).toBeHidden();
    await rail.getByText("Trash (1)").click();
    await rail.getByRole("button", { name: `Restore ${HIDDEN_PLAY_TITLE}` }).click();
    await expect(rail.getByRole("button", { name: `3 ${HIDDEN_PLAY_TITLE}` })).toBeVisible();

    // Hidden, it keeps its place in the rail and loses its number: the viewers will not see it.
    await page.getByRole("button", { name: "Hidden" }).click();
    await expect(rail.getByRole("button", { name: `${HIDDEN_PLAY_TITLE} (hidden)` })).toBeVisible();

    // Until the first publish the header says that there is none, and Share is there already:
    // editors are invited before the viewers have anything.
    await expect(page.getByText("Draft", { exact: true })).toBeVisible();
    await expect(page).toHaveTitle(`Edit: ${PLAYBOOK_TITLE} - AirRaid`);
    await page.getByRole("button", { name: "Share", exact: true }).click();
    const sharingInEdit = page.getByRole("dialog", { name: `Share "${PLAYBOOK_TITLE}"` });
    await expect(sharingInEdit).toContainText("Nothing is published yet.");
    await sharingInEdit.getByRole("button", { name: "Close" }).click();

    // Publishing leaves the page as it is, with the play that was open, and says that the viewers
    // have the playbook now.
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByRole("status").filter({ hasText: /^Published\./ })).toBeVisible();
    await expect(page).toHaveURL(/\/playbooks\/[0-9a-f-]+\/edit#.+$/);
    await expect(page.getByLabel("Play title")).toHaveValue(HIDDEN_PLAY_TITLE);
    await expect(page.getByText("Draft", { exact: true })).toHaveCount(0);

    // View is the open play as it is read, under the same header and beside the same list: the
    // switch changes what is under the play's name and nothing else. A hidden play is read like
    // any other, and says that the viewers have not got it.
    await page
      .getByRole("navigation", { name: "Mode" })
      .getByRole("link", { name: "View" })
      .click();
    await expect(page).toHaveURL(/\/playbooks\/[0-9a-f-]+#.+$/);
    await expect(page).toHaveTitle(`${PLAYBOOK_TITLE} - AirRaid`);
    await expect(page.getByLabel("Play title")).toHaveValue(HIDDEN_PLAY_TITLE);
    await expect(page.getByRole("img", { name: `Diagram of ${HIDDEN_PLAY_TITLE}` })).toBeVisible();
    await expect(page.getByText("Hidden from viewers")).toBeVisible();
    await expect(rail.getByRole("button", { name: `2 ${SECOND_PLAY_TITLE}` })).toBeVisible();
    await expect(page.getByRole("button", { name: "Publish" })).toBeDisabled();
  });

  const viewUrl = await test.step("switch the view link on", async () => {
    // The banner of a fresh publish names the next step, since a link does not exist until the
    // owner switches it on.
    await page.getByRole("status").getByRole("button", { name: "Share" }).click();
    await page.getByRole("switch", { name: "View link" }).click();
    const url = await page.getByLabel("View link URL").inputValue();
    expect(url).toMatch(/\/v\/[A-Za-z0-9_-]{32}$/);
    return url;
  });

  await test.step("a crafted invite link does not reach another route of the API", async () => {
    // The browser reads a backslash in a path as a slash, so this token would resolve to the
    // regenerate route if the page put it into the path as it is. The viewer's steps below open the
    // link created above, which is the check that it was not replaced.
    const playbookId = new URL(page.url()).pathname.split("/").at(-1);
    const tab = await page.context().newPage();
    await tab.goto(`/join/..%5Cplaybooks%5C${playbookId}%5Cview-link%5Cregenerate`);
    await expect(tab.getByText("This invite link no longer works")).toBeVisible();
    await tab.close();
  });

  // The viewer's context is a phone: the swipe layout and the sticky previous and next bar
  // are what PRD 2.2 describes, and the desktop project would not show them.
  const viewer = await browser.newContext(devices["iPhone 15"]);
  const viewerPage = await viewer.newPage();

  await test.step("a viewer reads the plays without an account", async () => {
    await viewerPage.goto(viewUrl);
    await expect(viewerPage.getByRole("heading", { name: PLAYBOOK_TITLE })).toBeVisible();
    await expect(viewerPage.getByRole("link", { name: FIRST_PLAY_TITLE })).toBeVisible();
    await expect(viewerPage.getByRole("link", { name: HIDDEN_PLAY_TITLE })).toHaveCount(0);
    // What is handed on says what it was made with, and the link says which copy it was followed from.
    await expect(viewerPage.getByRole("link", { name: "Made with AirRaid" })).toHaveAttribute(
      "href",
      "/?utm_source=view_link&utm_medium=made_with",
    );
    // A viewer has no account and has ticked nothing: the terms that bind them are a link away.
    await expect(viewerPage.getByRole("link", { name: "Terms of use" })).toHaveAttribute(
      "href",
      "/terms",
    );

    // The tag narrows the overview to the play that carries it, under the number it had.
    await viewerPage.getByRole("button", { name: TAG }).click();
    await expect(viewerPage.getByRole("link", { name: FIRST_PLAY_TITLE })).toHaveCount(0);
    await expect(viewerPage.getByRole("link", { name: `2 ${SECOND_PLAY_TITLE}` })).toBeVisible();
    await viewerPage.getByRole("button", { name: "Show all 2" }).click();
    await expect(viewerPage.getByRole("link", { name: FIRST_PLAY_TITLE })).toBeVisible();

    await viewerPage.getByRole("link", { name: new RegExp(SECOND_PLAY_TITLE) }).click();
    await expect(viewerPage.getByRole("heading", { level: 1 })).toContainText(SECOND_PLAY_TITLE);
    // The note is read as the two paragraphs the user left an empty line between.
    await expect(viewerPage.getByRole("paragraph").filter({ hasText: "Z: corner" })).toHaveText(
      "Z: corner at 12",
    );
    // The image route answers only the version the snapshot names, so a diagram that drew, at the
    // width publishing renders, is the page and the Worker agreeing on the URL.
    await expect(
      viewerPage.getByRole("img", { name: `Diagram of ${SECOND_PLAY_TITLE}` }),
    ).toHaveJSProperty("naturalWidth", 1600);
    await expect(viewerPage).toHaveURL(/#.+/);
    await expect(viewerPage.getByRole("button", { name: "Next" })).toBeDisabled();

    // A tap on the diagram lays it over the window, and a tap there puts it away with the play
    // still open.
    await viewerPage.getByRole("button", { name: /Enlarge$/ }).tap();
    const enlarged = viewerPage.getByRole("dialog", {
      name: `Diagram of ${SECOND_PLAY_TITLE}, enlarged`,
    });
    await enlarged.getByRole("button", { name: "Close" }).tap();
    await expect(enlarged).toHaveCount(0);
    await expect(viewerPage.getByRole("heading", { level: 1 })).toContainText(SECOND_PLAY_TITLE);

    // The diagram of the open play is a file for the asking, named after the playbook and the play.
    const exported = viewerPage.waitForEvent("download");
    await viewerPage.getByRole("button", { name: "Export PNG" }).click();
    expect((await exported).suggestedFilename()).toBe(
      `${PLAYBOOK_TITLE} 02 ${SECOND_PLAY_TITLE}.png`,
    );

    await viewerPage.getByRole("button", { name: "Previous" }).click();
    await expect(viewerPage.getByRole("heading", { level: 1 })).toContainText(FIRST_PLAY_TITLE);

    const copied = await viewer.newPage();
    await copied.goto(viewerPage.url());
    await expect(copied.getByRole("heading", { level: 1 })).toContainText(FIRST_PLAY_TITLE);
    await copied.close();

    await viewerPage.goBack();
    await expect(viewerPage.getByRole("heading", { name: PLAYBOOK_TITLE })).toBeVisible();
    // A PNG is of one play, so the overview offers the PDF alone.
    await expect(viewerPage.getByRole("link", { name: "PDF" })).toBeVisible();
    await expect(viewerPage.getByRole("button", { name: "Export PNG" })).toHaveCount(0);
  });

  await test.step("the user sets a password and the viewer has to enter it", async () => {
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Set", exact: true }).click();
    await expect(page.getByText("A password is set.")).toBeVisible();

    await viewerPage.reload();
    await expect(
      viewerPage.getByRole("heading", { name: "This playbook has a password" }),
    ).toBeVisible();
    await viewerPage.getByLabel("Password").fill("third-down");
    await viewerPage.getByRole("button", { name: "Open the playbook" }).click();
    await expect(viewerPage.getByRole("alert")).toContainText("isn't right");

    await viewerPage.getByLabel("Password").fill(PASSWORD);
    await viewerPage.getByRole("button", { name: "Open the playbook" }).click();
    await expect(viewerPage.getByRole("heading", { name: PLAYBOOK_TITLE })).toBeVisible();
  });

  await test.step("the print layout has a cover and one page per play", async () => {
    await viewerPage.goto(`${viewUrl}/print`);
    const cover = viewerPage.getByRole("region", { name: "Cover", exact: true });
    await expect(cover.getByRole("heading", { name: PLAYBOOK_TITLE })).toBeVisible();
    await expect(cover.getByRole("listitem")).toHaveText([
      new RegExp(FIRST_PLAY_TITLE),
      new RegExp(SECOND_PLAY_TITLE),
    ]);
    await expect(cover.getByRole("link", { name: "Made with AirRaid" })).toHaveAttribute(
      "href",
      "/?utm_source=pdf&utm_medium=made_with",
    );
    await expect(viewerPage.getByRole("region", { name: FIRST_PLAY_TITLE })).toBeVisible();
    await expect(viewerPage.getByRole("region", { name: SECOND_PLAY_TITLE })).toContainText(
      "F: hitch",
    );
    await expect(viewerPage.getByRole("button", { name: "Print or save as PDF" })).toBeVisible();
    // The button also turns up when every diagram failed, so one of them is checked to have drawn:
    // the print layout reads the images behind the password with the same cookie.
    await expect(
      viewerPage.getByRole("img", { name: `Diagram of ${SECOND_PLAY_TITLE}` }),
    ).toHaveJSProperty("naturalWidth", 1600);
  });

  await viewer.close();

  await test.step("the user prints the published version without a link", async () => {
    await page.getByRole("button", { name: "Close" }).click();
    await openHeaderMenu(page);
    await page.getByRole("link", { name: "Export PDF" }).click();
    const cover = page.getByRole("region", { name: "Cover", exact: true });
    await expect(cover.getByRole("heading", { name: PLAYBOOK_TITLE })).toBeVisible();
    await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeVisible();
    // Read behind the session, not behind the view link and its password.
    await expect(
      page.getByRole("img", { name: `Diagram of ${SECOND_PLAY_TITLE}` }),
    ).toHaveJSProperty("naturalWidth", 1600);
  });

  await test.step("the owner turns on the link of one play and a visitor opens it without an account", async () => {
    await page.getByRole("link", { name: "Back to the playbook" }).click();
    // The playbook opens on its first play, to be read. The link is of a play the viewers have:
    // the hidden one offers none.
    await expect(page.getByLabel("Play title")).toHaveValue(FIRST_PLAY_TITLE);
    await rail.getByRole("button", { name: `${HIDDEN_PLAY_TITLE} (hidden)` }).click();
    await expect(page.getByRole("button", { name: "Export PNG" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Play link" })).toHaveCount(0);
    await rail.getByRole("button", { name: `2 ${SECOND_PLAY_TITLE}` }).click();
    await page.getByRole("button", { name: "Play link" }).click();
    const sharing = page.getByRole("dialog", { name: `Play link for "${SECOND_PLAY_TITLE}"` });
    // The card a post of the link shows is drawn in this browser, from the published diagram, and
    // goes to the Worker once the link is on.
    const cardSent = page.waitForResponse(
      (response) =>
        response.request().method() === "PUT" && response.url().includes("/play-cards/"),
    );
    await sharing.getByRole("switch", { name: "Play link" }).click();
    const playUrl = await sharing.getByLabel("Play link URL").inputValue();
    expect(playUrl).toMatch(/\/p\/[A-Za-z0-9_-]{16}$/);
    expect((await cardSent).status()).toBe(204);
    await sharing.getByRole("button", { name: "Close" }).click();

    // The view link has a password by now. The play link has none: it is the one play, for
    // whoever has the link.
    const visitor = await browser.newContext(devices["iPhone 15"]);
    // Chromium has no share sheet here, so the page is given one that keeps what it was handed.
    // It is a string because the flow is compiled without the types of a page.
    await visitor.addInitScript({
      content: `navigator.share = async (data) => {
        document.documentElement.dataset.shared = JSON.stringify(data);
      };`,
    });
    const visitorPage = await visitor.newPage();
    const arrived = await visitorPage.goto(playUrl);
    // The link is unlisted: the page asks search engines to leave it out.
    expect(await arrived?.headerValue("x-robots-tag")).toBe("noindex");
    // A service that draws the preview of a link runs no script, so the card is named in the page
    // as it arrives.
    expect(await arrived?.text()).toMatch(
      new RegExp(`property="og:image" content="${playUrl}/card\\.png\\?v=\\d+"`),
    );
    await expect(visitorPage.getByRole("heading", { level: 1 })).toHaveText(SECOND_PLAY_TITLE);
    await expect(visitorPage).toHaveTitle(`${SECOND_PLAY_TITLE} - AirRaid`);
    await expect(visitorPage.getByRole("paragraph").filter({ hasText: "F: hitch" })).toHaveText(
      "F: hitch, sit against zone",
    );
    await expect(
      visitorPage.getByRole("img", { name: `Diagram of ${SECOND_PLAY_TITLE}` }),
    ).toHaveJSProperty("naturalWidth", 1600);
    // Nothing of the playbook the play is in.
    await expect(visitorPage.getByText(PLAYBOOK_TITLE)).toHaveCount(0);
    // The one way to hand the play on is the device's own share sheet.
    await visitorPage.getByRole("button", { name: "Share" }).click();
    await expect(visitorPage.locator("html")).toHaveAttribute(
      "data-shared",
      JSON.stringify({ title: SECOND_PLAY_TITLE, url: playUrl }),
    );
    await visitor.close();
  });

  await test.step("View shows an edit at once, and the header says that the viewers have not got it", async () => {
    await expect(page.getByRole("button", { name: "Publish" })).toBeDisabled();
    await page
      .getByRole("navigation", { name: "Mode" })
      .getByRole("link", { name: "Edit" })
      .click();
    await expect(page.getByLabel("Play title")).toHaveValue(SECOND_PLAY_TITLE);
    // The notes are where the user left them, pages and a publish ago.
    await expect(page.getByRole("button", { name: "Notes below the diagram" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.getByLabel("Notes", { exact: true }).fill("Y: corner, read the safety");
    // No wait for "Saved": View reads the play as the page holds it.
    await page
      .getByRole("navigation", { name: "Mode" })
      .getByRole("link", { name: "View" })
      .click();
    await expect(page.getByRole("paragraph").filter({ hasText: "Y: corner" })).toHaveText(
      "Y: corner, read the safety",
    );
    await expect(page.getByText("Unpublished changes")).toBeVisible();
    await expect(page.getByRole("button", { name: "Publish" })).toBeEnabled();
  });

  await test.step("an edit that cannot be saved keeps the user in the playbook until it is", async () => {
    await page
      .getByRole("navigation", { name: "Mode" })
      .getByRole("link", { name: "Edit" })
      .click();
    const saves = "**/api/plays/*";
    await page.route(saves, (route) =>
      route.request().method() === "PATCH" ? route.abort() : route.continue(),
    );
    await page.getByLabel("Notes", { exact: true }).fill("Y: corner, read the safety first");
    // The other way of having the play open is not a way out of the playbook, so it asks nothing.
    await page
      .getByRole("navigation", { name: "Mode" })
      .getByRole("link", { name: "View" })
      .click();
    await expect(page.getByRole("paragraph").filter({ hasText: "Y: corner" })).toHaveText(
      "Y: corner, read the safety first",
    );
    await page.getByRole("link", { name: "AirRaid, all playbooks" }).click();
    const unsaved = page.getByRole("dialog", { name: "Your latest changes aren't saved" });
    await expect(unsaved).toBeVisible();

    await page.unroute(saves);
    await unsaved.getByRole("button", { name: "Try again" }).click();
    await expect(page).toHaveURL("/playbooks");
    await page.goBack();
    await expect(page.getByRole("paragraph").filter({ hasText: "Y: corner" })).toHaveText(
      "Y: corner, read the safety first",
    );
  });

  await test.step("the sign-in a signed-out visitor starts carries the address they asked for", async () => {
    const playbookPath = new URL(page.url()).pathname;
    const visitor = await browser.newContext();
    const visitorPage = await visitor.newPage();
    // Google is not part of the flow: the request that starts the sign-in is as far as it goes.
    const signIn = visitorPage.waitForRequest("**/api/auth/sign-in/social");
    await visitorPage.route("**/api/auth/sign-in/social", (route) =>
      route.fulfill({ json: { redirect: false } }),
    );
    // The address answers with the editor entry whoever asks, so a search engine is told to leave
    // it out.
    const answer = await visitorPage.goto(playbookPath);
    expect(await answer?.headerValue("x-robots-tag")).toBe("noindex");
    // The landing page offers its two ways on under the headline and again at its foot.
    await visitorPage
      .getByRole("banner")
      .getByRole("button", { name: "Sign in with Google" })
      .click();
    expect((await signIn).postDataJSON()).toMatchObject({ callbackURL: playbookPath });
    await visitor.close();
  });

  await test.step("a visitor goes from the landing page to the sample playbook and reads it, and the Worker hears nothing of it", async () => {
    const visitor = await browser.newContext(devices["iPhone 15"]);
    const visitorPage = await visitor.newPage();
    // The sample's API is in the page. What the page asks the Worker is whether the visitor is
    // signed in, to know which way on to offer, and nothing else under /api.
    const requestsToTheApi: string[] = [];
    visitorPage.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith("/api/") && !pathname.startsWith("/api/auth/")) {
        requestsToTheApi.push(`${request.method()} ${pathname}`);
      }
    });

    const landing = await visitorPage.goto("/");
    expect(await landing?.headerValue("x-robots-tag")).toBeNull();
    // The video of a play being drawn starts when it comes into view, and its button stops it.
    await visitorPage.getByRole("button", { name: "Play the video" }).scrollIntoViewIfNeeded();
    await visitorPage.getByRole("button", { name: "Pause the video" }).click();
    await expect(visitorPage.getByRole("button", { name: "Play the video" })).toBeVisible();
    await visitorPage
      .getByRole("banner")
      .getByRole("link", { name: "Try the sample playbook" })
      .click();
    // The sample opens on its first play, to be read. On a phone the list of its plays is a tap
    // away, with the hidden ones in it.
    await expect(visitorPage).toHaveURL(/\/sample#.+$/);
    await expect(visitorPage.getByRole("heading", { name: "Sample playbook" })).toBeVisible();
    await expect(visitorPage.getByText("This is a sample playbook.")).toBeVisible();
    await expect(visitorPage.getByLabel("Play title")).toHaveValue(SAMPLE_FIRST_PLAY_TITLE);
    const samplePlays = visitorPage.getByRole("navigation", { name: "Plays" });
    await visitorPage.getByRole("button", { name: "Plays", exact: true }).click();
    await expect(
      samplePlays.getByRole("button", { name: "Gun Trey Rt - GT Counter Bash (hidden)" }),
    ).toBeVisible();

    await samplePlays.getByRole("button", { name: "8 I Pro Rt - Power Pass Y-Cross" }).click();
    await expect(visitorPage.getByLabel("Play title")).toHaveValue("I Pro Rt - Power Pass Y-Cross");
    // The image is drawn in this page, from the play as it stands, at the width a publish draws.
    await expect(
      visitorPage.getByRole("img", { name: "Diagram of I Pro Rt - Power Pass Y-Cross" }),
    ).toHaveJSProperty("naturalWidth", 1600);

    // Two of the sample's ten plays are hidden, and what is published leaves them out.
    await openHeaderMenu(visitorPage);
    await visitorPage.getByRole("link", { name: "Export PDF" }).click();
    const cover = visitorPage.getByRole("region", { name: "Cover", exact: true });
    await expect(cover.getByRole("listitem")).toHaveCount(8);
    await visitorPage.getByRole("link", { name: "Back to the playbook" }).click();
    await expect(visitorPage.getByRole("heading", { name: "Sample playbook" })).toBeVisible();

    // Google is not part of the flow: the request that starts the sign-in is as far as it goes.
    const signIn = visitorPage.waitForRequest("**/api/auth/sign-in/social");
    await visitorPage.route("**/api/auth/sign-in/social", (route) =>
      route.fulfill({ json: { redirect: false } }),
    );
    await visitorPage.getByRole("button", { name: "Make your own" }).click();
    expect((await signIn).postDataJSON()).toMatchObject({ callbackURL: "/playbooks" });

    expect(requestsToTheApi).toEqual([]);
    await visitor.close();
  });

  await test.step("a visitor edits the sample and publishes it, in their own page alone", async () => {
    const visitor = await browser.newContext();
    const visitorPage = await visitor.newPage();
    const requestsToTheApi: string[] = [];
    visitorPage.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith("/api/") && !pathname.startsWith("/api/auth/")) {
        requestsToTheApi.push(`${request.method()} ${pathname}`);
      }
    });

    // The switch keeps the play that is open: it is chosen first, and how it is opened second.
    const mode = visitorPage.getByRole("navigation", { name: "Mode" });
    const samplePlays = visitorPage.getByRole("navigation", { name: "Plays" });
    const title = visitorPage.getByLabel("Play title");
    await visitorPage.goto("/sample");
    await samplePlays.getByRole("button", { name: "3 Gun Trips Rt - Tunnel Screen" }).click();
    await mode.getByRole("link", { name: "Edit" }).click();
    // The pages are the application's own, at the sample's addresses.
    await expect(visitorPage).toHaveURL(/\/sample\/edit#.+$/);
    await expect(title).toHaveValue("Gun Trips Rt - Tunnel Screen");
    await expect(visitorPage.getByLabel("Notes", { exact: true })).toBeVisible();
    await mode.getByRole("link", { name: "View" }).click();
    await expect(visitorPage).toHaveURL(/\/sample#.+$/);
    await expect(title).toHaveValue("Gun Trips Rt - Tunnel Screen");
    await expect(visitorPage.getByRole("img", { name: /Tunnel Screen/ })).toBeVisible();
    await expect(visitorPage.getByText("Your changes won't be kept.")).toBeVisible();
    await expect(visitorPage.getByRole("button", { name: "Publish" })).toBeDisabled();

    // A play is renamed in View as in Edit, and the list beside it has the new name at once.
    await samplePlays.getByRole("button", { name: `1 ${SAMPLE_FIRST_PLAY_TITLE}` }).click();
    await title.fill("Zone Read, renamed by a visitor");
    await expect(
      samplePlays.getByRole("button", { name: "1 Zone Read, renamed by a visitor" }),
    ).toBeVisible();
    await expect(visitorPage.getByText("Unpublished changes")).toBeVisible();
    await visitorPage.getByRole("button", { name: "Publish" }).click();

    // Publishing leaves the page where it is, and what is published has the play as the visitor
    // left it.
    await expect(visitorPage.getByText("Published.")).toBeVisible();
    await expect(visitorPage).toHaveURL(/\/sample#.+$/);
    await expect(visitorPage.getByRole("button", { name: "Publish" })).toBeDisabled();
    await openHeaderMenu(visitorPage);
    await visitorPage.getByRole("link", { name: "Export PDF" }).click();
    await expect(
      visitorPage.getByRole("region", { name: "Cover", exact: true }).getByRole("listitem").first(),
    ).toHaveText(/Zone Read, renamed by a visitor/);
    await visitorPage.getByRole("link", { name: "Back to the playbook" }).click();

    // The sample has nobody to share with: Share shows what sharing is, and its switches stay off.
    await visitorPage.getByRole("button", { name: "Share" }).click();
    await expect(visitorPage.getByText("Sharing is off in the sample playbook.")).toBeVisible();
    await expect(visitorPage.getByRole("switch", { name: "View link" })).toBeDisabled();
    await expect(visitorPage.getByRole("switch", { name: "Invite link" })).toBeDisabled();
    await visitorPage.getByRole("dialog").getByRole("button", { name: "Close" }).click();

    // A play is added to be drawn: from View the page goes to Edit of it.
    await expect(title).toHaveValue("Zone Read, renamed by a visitor");
    await samplePlays.getByRole("button", { name: "Add play" }).click();
    await expect(visitorPage).toHaveURL(/\/sample\/edit#.+$/);
    await expect(title).toHaveValue("Untitled play");

    expect(requestsToTheApi).toEqual([]);
    await visitor.close();
  });

  await test.step("an account from before the terms were agreed to agrees before it reaches its pages", async () => {
    const earlier = await browser.newContext();
    await signInAs(earlier, "Earlier", { handle: `earlier-${crypto.randomUUID().slice(0, 8)}` });
    const earlierPage = await earlier.newPage();
    await earlierPage.goto("/playbooks");
    await expect(earlierPage.getByRole("heading", { name: "Terms of use" })).toBeVisible();
    await expect(earlierPage.getByRole("button", { name: "Continue" })).toBeDisabled();
    await earlierPage.getByRole("checkbox", { name: /^I agree to the terms of use/ }).check();
    await earlierPage.getByRole("button", { name: "Continue" }).click();
    // The page that was asked for is the one that comes up.
    await expect(earlierPage.getByRole("heading", { name: "No playbooks yet" })).toBeVisible();
    await earlier.close();
  });

  await test.step("a new user takes the sample playbook from the empty list, which says what it is creating", async () => {
    const newcomer = await browser.newContext(devices["iPhone 15"]);
    await signInAs(newcomer, "Newcomer");
    const newcomerPage = await newcomer.newPage();
    await newcomerPage.goto("/playbooks");
    await newcomerPage.getByRole("radio").first().check();
    await newcomerPage.getByRole("checkbox", { name: /^I agree to the terms of use/ }).check();
    await newcomerPage.getByRole("button", { name: "Continue" }).click();
    await expect(newcomerPage.getByRole("heading", { name: "No playbooks yet" })).toBeVisible();

    // The request is held until the list was read: the dev server answers before the words
    // could be, and a phone on a slow connection does not.
    let letRequestGo = () => {};
    const isRead = new Promise<void>((resolve) => {
      letRequestGo = resolve;
    });
    await newcomerPage.route("**/api/playbooks", async (route) => {
      if (route.request().method() === "POST") await isRead;
      await route.continue();
    });
    await newcomerPage.getByRole("button", { name: "Try the sample playbook" }).click();
    await expect(
      newcomerPage.getByRole("status").filter({ hasText: /^Creating the sample playbook…$/ }),
    ).toBeVisible();
    await expect(newcomerPage.getByRole("button", { name: "New playbook" })).toBeDisabled();
    letRequestGo();

    // Edit opens on the first of the sample's plays, and the list has the playbook whole.
    await expect(newcomerPage).toHaveURL(/\/playbooks\/[^/]+\/edit#.+$/);
    await expect(newcomerPage.getByLabel("Play title")).toHaveValue(SAMPLE_FIRST_PLAY_TITLE);
    // The open play is in the address, so a reload opens it again.
    await newcomerPage.getByRole("button", { name: "Next play" }).click();
    await expect(newcomerPage.getByLabel("Play title")).toHaveValue("Ace Rt - Wide Zone Keeper Rt");
    await newcomerPage.reload();
    await expect(newcomerPage.getByLabel("Play title")).toHaveValue("Ace Rt - Wide Zone Keeper Rt");
    await newcomerPage.goto("/playbooks");
    await expect(
      newcomerPage.getByRole("listitem").filter({ hasText: "Sample playbook" }),
    ).toContainText("Plays: 10");
    await newcomer.close();
  });

  await test.step("a play is duplicated with its tags, right after the original", async () => {
    await page
      .getByRole("navigation", { name: "Mode" })
      .getByRole("link", { name: "Edit" })
      .click();
    await rail.getByRole("button", { name: `2 ${SECOND_PLAY_TITLE}` }).click();
    await page.getByRole("button", { name: "Duplicate play" }).click();
    await expect(page.getByLabel("Play title")).toHaveValue(`${SECOND_PLAY_TITLE} (copy)`);
    await expect(page.getByRole("list", { name: "Play tags" })).toHaveText(TAG);
    // The hidden play has no number, so the copy's "3" would not tell its place from the end.
    await expect(
      rail.getByRole("button", {
        name: new RegExp(`^(\\d+ )?(${SECOND_PLAY_TITLE}|${HIDDEN_PLAY_TITLE})`),
      }),
    ).toHaveText([/Smash$/, /Smash \(copy\)$/, new RegExp(HIDDEN_PLAY_TITLE)]);
  });

  await test.step("a play is saved as a template under its title", async () => {
    await page.getByRole("button", { name: "Save as template" }).click();
    await expect(page.getByLabel("Template title")).toHaveValue(`${SECOND_PLAY_TITLE} (copy)`);
    await expect(
      rail.getByRole("button", { name: `New play from ${SECOND_PLAY_TITLE} (copy)` }),
    ).toBeVisible();
  });

  await test.step("Details says who owns the playbook", async () => {
    await openHeaderMenu(page);
    await page.getByRole("button", { name: "Details" }).click();
    const info = page.getByRole("dialog", { name: `Details of "${PLAYBOOK_TITLE}"` });
    await expect(info.getByRole("definition").first()).toHaveText("You");
    await info.getByRole("button", { name: "Close" }).click();
  });

  await test.step("on a phone the list is a tap away from the open play, in Edit and in View, and the playbook's own controls stay in reach", async () => {
    const desktop = page.viewportSize();
    if (desktop === null) throw new Error("the user's page has no viewport to return to");
    await page.setViewportSize({ width: 390, height: 844 });

    // The page has the open play alone there, under a bar that leads to the list and to the plays
    // before and after it. The list takes the screen until a play is picked.
    await expect(rail).toBeHidden();
    await page.getByRole("button", { name: "Plays", exact: true }).click();
    await rail.getByRole("button", { name: `2 ${SECOND_PLAY_TITLE}` }).click();
    await expect(rail).toBeHidden();
    await expect(page.getByLabel("Play title")).toHaveValue(SECOND_PLAY_TITLE);
    await page.getByRole("button", { name: "Next play" }).click();
    await expect(page.getByLabel("Play title")).toHaveValue(`${SECOND_PLAY_TITLE} (copy)`);

    // View of the play is under the same bar.
    await page
      .getByRole("navigation", { name: "Mode" })
      .getByRole("link", { name: "View" })
      .click();
    await expect(
      page.getByRole("img", { name: `Diagram of ${SECOND_PLAY_TITLE} (copy)` }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Previous play" }).click();
    await expect(page.getByLabel("Play title")).toHaveValue(SECOND_PLAY_TITLE);

    // The header is one row there, with the playbook's name in it. The switcher is drawn against
    // the window and cannot be scrolled to, so a part of it past the side is out of reach. Share
    // is in the menu.
    await page.getByRole("button", { name: "Switch playbook" }).click();
    await expect(page.getByRole("searchbox", { name: "Search playbooks" })).toBeInViewport({
      ratio: 1,
    });
    await page.keyboard.press("Escape");
    await openHeaderMenu(page);
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await page
      .getByRole("dialog", { name: `Share "${PLAYBOOK_TITLE}"` })
      .getByRole("button", { name: "Close" })
      .click();

    await page.setViewportSize(desktop);
  });

  await test.step("the operator finds the user and the playbook, which has a code and no title", async () => {
    // To a user, the operator's pages are an address with nothing behind it.
    const userPage = await page.context().newPage();
    await userPage.goto("/admin");
    await expect(userPage.getByText("There's no page at this address.")).toBeVisible();
    await userPage.close();

    const { email, passphrase } = readOperatorVars();
    const operator = await browser.newContext();
    await signInAs(operator, "Operator", { email });
    const operatorPage = await operator.newPage();
    await operatorPage.goto("/admin");
    await operatorPage.getByLabel("Passphrase").fill(passphrase);
    await operatorPage.getByRole("button", { name: "Unlock" }).click();
    await expect(operatorPage.getByRole("heading", { name: "Overview" })).toBeVisible();

    await operatorPage.getByRole("link", { name: "Accounts" }).click();
    await operatorPage.getByLabel("Email address, user ID, or name").fill(userHandle);
    await operatorPage.getByRole("button", { name: "Search" }).click();
    await operatorPage.getByRole("row", { name: userHandle }).getByRole("link").click();
    await expect(operatorPage.getByRole("heading", { name: "Sam Riverside" })).toBeVisible();
    await operatorPage.getByRole("row", { name: /Owner/ }).getByRole("link").click();
    await expect(operatorPage.getByRole("heading", { name: /^Playbook [B-Z]{6}$/ })).toBeVisible();
    await expect(operatorPage.getByText("On, with a password")).toBeVisible();
    await expect(operatorPage.getByText(PLAYBOOK_TITLE)).toHaveCount(0);
    await operator.close();
  });

  await test.step("the user hands a shared playbook over and deletes the account", async () => {
    // A second user joins a second playbook through its invite link, which only the API gives
    // here, to keep the setup short.
    const { playbook } = await (
      await page.request.post("/api/playbooks", { data: { title: SHARED_PLAYBOOK_TITLE } })
    ).json();
    const { inviteLink } = await (
      await page.request.post(`/api/playbooks/${playbook.id}/invite-link`)
    ).json();
    const assistant = await browser.newContext();
    await signInAs(assistant, "Assistant");
    const assistantPage = await assistant.newPage();
    await assistantPage.goto(`/join/${inviteLink.token}`);
    await assistantPage.getByRole("radio").first().check();
    await assistantPage.getByRole("checkbox", { name: /^I agree to the terms of use/ }).check();
    await assistantPage.getByRole("button", { name: "Continue" }).click();
    // The link joins nothing by itself: it says which playbook, whose, and as what.
    await expect(
      assistantPage.getByRole("heading", { name: `Join "${SHARED_PLAYBOOK_TITLE}"?` }),
    ).toBeVisible();
    await expect(assistantPage.getByText(/Sam Riverside.*owns this playbook/)).toBeVisible();
    await assistantPage.getByRole("button", { name: "Join" }).click();
    await expect(
      assistantPage.getByRole("heading", { name: SHARED_PLAYBOOK_TITLE, exact: true }),
    ).toBeVisible();

    // An editor has no Share. They take a copy that is their own, which opens with its title
    // ready to be changed.
    await assistantPage.goto("/playbooks");
    const shared = assistantPage.getByRole("listitem").filter({ hasText: SHARED_PLAYBOOK_TITLE });
    await chooseFromRowMenu(assistantPage, SHARED_PLAYBOOK_TITLE, "Duplicate");
    await expect(assistantPage.getByLabel("Playbook title")).toHaveValue(
      `${SHARED_PLAYBOOK_TITLE} (copy)`,
    );
    await assistantPage.getByLabel("Playbook title").fill(COPIED_PLAYBOOK_TITLE);
    await assistantPage.getByLabel("Playbook title").press("Enter");
    await expect(assistantPage.getByRole("heading", { name: COPIED_PLAYBOOK_TITLE })).toBeVisible();

    // The copy is deleted, which can be taken back for 30 days, and restored.
    await assistantPage.goto("/playbooks");
    const copy = assistantPage.getByRole("listitem").filter({ hasText: COPIED_PLAYBOOK_TITLE });
    await chooseFromRowMenu(assistantPage, COPIED_PLAYBOOK_TITLE, "Delete");
    await confirm(assistantPage, `Delete "${COPIED_PLAYBOOK_TITLE}"?`, "Delete");
    await assistantPage.getByText("Trash (1)").click();
    await expect(copy).toContainText("30 days left");
    await assistantPage.getByRole("button", { name: `Restore ${COPIED_PLAYBOOK_TITLE}` }).click();
    await expect(copy.getByRole("link", { name: new RegExp(COPIED_PLAYBOOK_TITLE) })).toBeVisible();

    // They see who is in the shared playbook, from its row in the list, and leave it from Edit,
    // which goes to the list. The invite link is still on, so it takes them back.
    await assistantPage.goto("/playbooks");
    await chooseFromRowMenu(assistantPage, SHARED_PLAYBOOK_TITLE, "Editors");
    const editors = assistantPage.getByRole("dialog", {
      name: `Editors of "${SHARED_PLAYBOOK_TITLE}"`,
    });
    await expect(editors.getByRole("listitem")).toHaveText([/Sam Riverside.*Owner/, /Assistant/]);
    await assistantPage.goto(`/playbooks/${playbook.id}/edit`);
    await openHeaderMenu(assistantPage);
    await assistantPage.getByRole("button", { name: "Editors" }).click();
    await editors.getByRole("button", { name: "Leave" }).click();
    await confirm(assistantPage, `Leave "${SHARED_PLAYBOOK_TITLE}"?`, "Leave");
    await expect(
      assistantPage.getByRole("heading", { name: "Playbooks", exact: true }),
    ).toBeVisible();
    await expect(shared).toHaveCount(0);
    await assistantPage.goto(`/join/${inviteLink.token}`);
    await assistantPage.getByRole("button", { name: "Join" }).click();
    await expect(
      assistantPage.getByRole("heading", { name: SHARED_PLAYBOOK_TITLE, exact: true }),
    ).toBeVisible();

    // The list says which of the owner's playbooks are published.
    await page.goto("/playbooks");
    const sharing = page.getByRole("dialog", { name: `Share "${SHARED_PLAYBOOK_TITLE}"` });
    const rows = page.getByRole("listitem");
    await expect(rows.filter({ hasText: PLAYBOOK_TITLE })).toContainText("Published");
    await expect(rows.filter({ hasText: SHARED_PLAYBOOK_TITLE })).toContainText("Draft");

    // The account menu is also where a signed-in user finds whom to write to. Its button is at
    // the foot of the sidebar, so the menu opens over it: under it there is no room.
    await page.getByRole("button", { name: "Account" }).click();
    const contact = page.getByRole("button", { name: /^Copy contact email/ });
    await expect(contact).toContainText("@");
    await expect(contact).toBeInViewport();
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Settings" })
      .click();
    await page.getByRole("link", { name: "Delete account" }).click();
    await expect(page.getByRole("listitem")).toHaveCount(2);
    // The page links to where a playbook is shared, which is where it gets another owner. The
    // same dialog is in Edit, and the user who hands the playbook over there goes on in it as
    // an editor: without Share, and with "Editors" among the other actions.
    await page.getByRole("link", { name: `Share ${SHARED_PLAYBOOK_TITLE}` }).click();
    await expect(sharing.getByRole("button", { name: "Make owner" })).toBeVisible();
    await page.goto(`/playbooks/${playbook.id}/edit`);
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await sharing.getByRole("button", { name: "Make owner" }).click();
    await confirm(page, `Make Assistant the owner of "${SHARED_PLAYBOOK_TITLE}"?`, "Make owner");
    await expect(page.getByRole("button", { name: "Share", exact: true })).toHaveCount(0);
    await openHeaderMenu(page);
    await expect(page.getByRole("button", { name: "Editors" })).toBeVisible();
    await page.goto("/profile/delete");
    await expect(page.getByRole("listitem")).toHaveText([new RegExp(PLAYBOOK_TITLE)]);
    await expect(page.getByRole("button", { name: "Delete account" })).toBeDisabled();
    await page.getByLabel("User ID").fill(userHandle);
    await page.getByRole("button", { name: "Delete account" }).click();
    await expect(page.getByRole("heading", { name: "Account deleted" })).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("button", { name: /Sign in/ }).first()).toBeVisible();

    await page.goto(viewUrl);
    await expect(page.getByText("This link doesn't work")).toBeVisible();
    await assistantPage.goto("/playbooks");
    // Share is the owner's alone, so the row offers it once the playbook is theirs.
    await assistantPage
      .getByRole("button", { name: `More actions for ${SHARED_PLAYBOOK_TITLE}` })
      .click();
    await expect(assistantPage.getByRole("button", { name: "Share", exact: true })).toBeVisible();
    await assistantPage.keyboard.press("Escape");
    sharedPlaybookId = playbook.id;
    sharedOwnerPage = assistantPage;
  });

  await test.step("the operator switches the invite link off, then suspends the playbook and its owner", async () => {
    if (sharedOwnerPage === null) throw new Error("the shared playbook has no owner's page");
    const ownerPage: Page = sharedOwnerPage;
    const { email, passphrase } = readOperatorVars();
    const operator = await browser.newContext();
    await signInAs(operator, "Operator", { email });
    const operatorPage = await operator.newPage();
    await operatorPage.goto(`/admin/playbooks/${sharedPlaybookId}`);
    await operatorPage.getByLabel("Passphrase").fill(passphrase);
    await operatorPage.getByRole("button", { name: "Unlock" }).click();

    await operatorPage.getByRole("button", { name: "Turn off the invite link" }).click();
    const dialog = operatorPage.getByRole("dialog");
    await dialog.getByLabel("Reason").fill("The user who sent it out has left");
    await dialog.getByRole("button", { name: "Turn off the invite link" }).click();
    await expect(
      operatorPage.getByRole("button", { name: "Turn off the invite link" }),
    ).toHaveCount(0);
    await expect(operatorPage.getByText("The user who sent it out has left")).toBeVisible();

    await operatorPage.getByRole("link", { name: "Log" }).click();
    await expect(
      operatorPage.getByRole("row", { name: /The user who sent it out has left/ }).first(),
    ).toContainText("Turned off the invite link of playbook");

    // A suspended playbook is still its members' to read, and says why nothing else works.
    await operatorPage.goto(`/admin/playbooks/${sharedPlaybookId}`);
    await operatorPage.getByRole("button", { name: "Suspend playbook" }).click();
    await dialog.getByLabel("Reason").fill("Reported for what it shows");
    await dialog.getByRole("button", { name: "Suspend playbook" }).click();
    await expect(operatorPage.getByRole("button", { name: "Lift suspension" })).toBeVisible();
    await ownerPage.reload();
    const suspendedItem = ownerPage
      .getByRole("listitem")
      .filter({ hasText: SHARED_PLAYBOOK_TITLE });
    await expect(suspendedItem).toContainText("Suspended");
    await suspendedItem.getByRole("button", { name: /^More actions/ }).click();
    await expect(ownerPage.getByRole("button", { name: "Delete", exact: true })).toBeVisible();
    await expect(ownerPage.getByRole("button", { name: "Share", exact: true })).toHaveCount(0);
    await ownerPage.keyboard.press("Escape");
    await suspendedItem.getByRole("link").click();
    await expect(ownerPage.getByText("This playbook has been suspended")).toBeVisible();
    await expect(ownerPage.getByRole("link", { name: "Edit" })).toHaveCount(0);

    // A suspended account signs in to one page.
    await operatorPage.getByRole("row", { name: /Owner/ }).getByRole("link").click();
    await operatorPage.getByRole("button", { name: "Suspend account" }).click();
    await dialog.getByLabel("Reason").fill("Owns the playbook that was reported");
    await dialog.getByRole("button", { name: "Suspend account" }).click();
    await expect(operatorPage.getByRole("button", { name: "Lift suspension" })).toBeVisible();
    await ownerPage.goto("/playbooks");
    await expect(ownerPage.getByRole("heading", { name: "Account suspended" })).toBeVisible();
    await ownerPage.context().close();
    await operator.close();
  });
});
