import type { PlayDataInput } from "@yamat47/playmaker";
import { diagram } from "./diagram";
import { GUN_TRIPS_RT, I_PRO_RT } from "./formations";

// The templates a new playbook starts with: an offensive formation against a defensive front, the
// thing a coach draws before every play. They are the playbook's own from then on, to change or
// delete. The titles read as a coach writes them: the personnel (backs, then tight ends), the
// formation and its strength, and the front.
export const STARTER_TEMPLATES: readonly {
  readonly title: string;
  readonly data: PlayDataInput;
}[] = [
  {
    title: "21 I Pro Rt vs. 4-3 Over",
    data: diagram(I_PRO_RT, [
      ["E", 20.5, 1.5],
      ["N", 25.5, 1.5],
      ["T", 30, 1.5],
      ["E", 35.5, 1.5],
      ["W", 22.5, 5],
      ["M", 27, 5],
      ["S", 34.5, 5],
      ["CB", 6.5, 6],
      ["CB", 46.5, 6],
      ["FS", 23, 11],
      ["SS", 32, 9],
    ]),
  },
  {
    title: "10 Gun Trips Rt vs. 3-4 Odd",
    data: diagram(GUN_TRIPS_RT, [
      ["E", 20.5, 1.5],
      ["N", 26.5, 1.5],
      ["E", 32.5, 1.5],
      ["W", 17.5, 2.5],
      ["M", 24.5, 5],
      ["T", 29, 5],
      ["S", 36, 4.5],
      ["CB", 6, 6],
      ["CB", 47.5, 6],
      ["SS", 41.5, 8.5],
      ["FS", 24, 12],
    ]),
  },
];
