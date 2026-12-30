import { inArray } from "drizzle-orm";
import { user } from "../../drizzle/schema";
import type { Db } from "./db";

// A user ID is not typed but picked from a few that Airraid offers: a region of an NFL team and the
// name of a play, as in `seattle-mesh`. A coach has nothing to think up, and no ID can be
// offensive or pass for another coach's.
//
// Every part is one word, so the hyphen only ever stands between two parts, as in the names Heroku
// gives an app: the regions of two words (Green Bay, New York) are left out. The regions are the
// places the teams are named after, never the teams. A word that reads as something else next to a
// region is left out of the plays: a team (jet, rocket), a newspaper (post), a disaster (flood),
// a wheel clamp (boot), and the ones that are not about football out of context.
export const HANDLE_REGIONS = [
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

export const HANDLE_PLAYS = [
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

// What follows an ID once the plain ones run short, read as a jersey number: `seattle-mesh-12`.
const NUMBER_MIN = 2;
const NUMBER_MAX = 99;

const OFFERED_HANDLE = new RegExp(
  `^(?:${HANDLE_REGIONS.join("|")})-(?:${HANDLE_PLAYS.join("|")})(?:-([1-9][0-9]*))?$`,
);

/** Whether the ID is one Airraid could have offered, which is the only kind a user can take. */
export function isOfferedHandle(handle: string): boolean {
  const match = OFFERED_HANDLE.exec(handle);
  if (match === null) return false;
  const [, number] = match;
  return number === undefined || (Number(number) >= NUMBER_MIN && Number(number) <= NUMBER_MAX);
}

function pick(items: readonly [string, ...string[]]): string {
  return items[Math.floor(Math.random() * items.length)] ?? items[0];
}

function drawPlain(): string {
  return `${pick(HANDLE_REGIONS)}-${pick(HANDLE_PLAYS)}`;
}

function drawNumbered(): string {
  const number = NUMBER_MIN + Math.floor(Math.random() * (NUMBER_MAX - NUMBER_MIN + 1));
  return `${drawPlain()}-${number}`;
}

const SUGGESTION_COUNT = 3;
const DRAW_SIZE = 12;

// A few IDs nobody holds, different at every call. Each round draws more than it needs and drops
// the held ones with one query. The numbered rounds fill only what the plain one left open, so an
// ID gets a number when most of the plain ones are held and not before. An ID offered here can
// still be taken by the time it is chosen; PUT /api/me answers that.
export async function suggestHandles(db: Db): Promise<string[]> {
  const free = new Set<string>();
  for (const draw of [drawPlain, drawNumbered, drawNumbered]) {
    if (free.size >= SUGGESTION_COUNT) break;
    const drawn = [...new Set(Array.from({ length: DRAW_SIZE }, draw))];
    const rows = await db
      .select({ handle: user.handle })
      .from(user)
      .where(inArray(user.handle, drawn));
    const held = new Set(rows.map(({ handle }) => handle));
    for (const handle of drawn) {
      if (!held.has(handle)) free.add(handle);
    }
  }
  return [...free].slice(0, SUGGESTION_COUNT);
}
