import { inArray } from "drizzle-orm";
import { user } from "../../drizzle/schema";
import type { Db } from "./db";

// A user ID is not typed but picked from a few that Airraid offers: a region of an NFL team, the
// name of a play, and a jersey number, as in `seattle-mesh-12`. A coach has nothing to think up,
// and no ID can be offensive or pass for another coach's. The number is there from the first ID
// on, not only once the words run out: it makes a hundred thousand IDs of a thousand, so two
// coaches seldom get the same one offered.
//
// Every part is one word, so the hyphen only ever stands between two parts, as in the names Heroku
// gives an app: the regions of two words (Green Bay, New York) are left out. The regions are the
// places the teams are named after, never the teams. A word that reads as something else next to a
// region is left out of the plays: a team (jet, rocket), a newspaper (post), a disaster (flood),
// a wheel clamp (boot), and the ones that are not about football out of context.
const REGIONS = [
  "arizona",
  "atlanta",
  "baltimore",
  "buffalo",
  "carolina",
  "chicago",
  "cincinnati",
  "cleveland",
  "dallas",
  "denver",
  "detroit",
  "houston",
  "indianapolis",
  "jacksonville",
  "miami",
  "minnesota",
  "philadelphia",
  "pittsburgh",
  "seattle",
  "tennessee",
  "washington",
] as const;

const PLAYS = [
  "bash",
  "bubble",
  "choice",
  "corner",
  "counter",
  "cross",
  "curl",
  "dagger",
  "dart",
  "dig",
  "dive",
  "draw",
  "drift",
  "drive",
  "duo",
  "fade",
  "hitch",
  "iso",
  "keeper",
  "lead",
  "levels",
  "mesh",
  "midline",
  "mills",
  "option",
  "pitch",
  "power",
  "reverse",
  "sail",
  "scissors",
  "screen",
  "seam",
  "shallow",
  "slant",
  "smash",
  "snag",
  "spacing",
  "spot",
  "stick",
  "stretch",
  "sweep",
  "toss",
  "trap",
  "tunnel",
  "veer",
  "verts",
  "waggle",
  "wham",
  "wheel",
  "zone",
] as const;

const NUMBER_MIN = 1;
const NUMBER_MAX = 99;

const OFFERED_HANDLE = new RegExp(
  `^(?:${REGIONS.join("|")})-(?:${PLAYS.join("|")})-([1-9][0-9]*)$`,
);

/** Whether the ID is one Airraid could have offered, which is the only kind a user can take. */
export function isOfferedHandle(handle: string): boolean {
  const number = Number(OFFERED_HANDLE.exec(handle)?.[1]);
  return number >= NUMBER_MIN && number <= NUMBER_MAX;
}

function pick(items: readonly [string, ...string[]]): string {
  return items[Math.floor(Math.random() * items.length)] ?? items[0];
}

function draw(): string {
  const number = NUMBER_MIN + Math.floor(Math.random() * (NUMBER_MAX - NUMBER_MIN + 1));
  return `${pick(REGIONS)}-${pick(PLAYS)}-${number}`;
}

const SUGGESTION_COUNT = 3;
const DRAW_SIZE = 12;

// A few IDs nobody holds, different at every call: more are drawn than needed, and the held ones
// are dropped with one query. The answer is short of three only when most of the IDs drawn are
// held, which is far off. An ID offered here can still be taken by the time it is chosen;
// PUT /api/me answers that.
export async function suggestHandles(db: Db): Promise<string[]> {
  const drawn = [...new Set(Array.from({ length: DRAW_SIZE }, draw))];
  const rows = await db
    .select({ handle: user.handle })
    .from(user)
    .where(inArray(user.handle, drawn));
  const held = new Set(rows.map(({ handle }) => handle));
  return drawn.filter((handle) => !held.has(handle)).slice(0, SUGGESTION_COUNT);
}
