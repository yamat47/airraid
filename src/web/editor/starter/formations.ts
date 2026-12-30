import { LINE } from "./diagram";

// The formations more than one shipped diagram lines up in, so a formation is moved in one
// place. A diagram that changes a spot spreads the formation and names the spot again.

export const I_PRO_RT = {
  ...LINE,
  Y: [34.5, -1, "square"],
  QB: [26.5, -3],
  FB: [26.5, -6],
  TB: [26.5, -8.5],
  X: [6.5, -1],
  Z: [46.5, -2],
} as const;

/** Trips to the right with nobody attached: the Y is the inside receiver. */
export const GUN_TRIPS_RT = {
  ...LINE,
  QB: [26.5, -5],
  RB: [24, -5],
  X: [5.5, -1],
  Y: [36, -2],
  H: [42, -2],
  Z: [47.5, -1],
} as const;

/** Trips to the right with the Y attached as a tight end. */
export const GUN_TREY_RT = {
  ...LINE,
  Y: [34.5, -1, "square"],
  QB: [26.5, -5],
  RB: [23.5, -5],
  X: [5.5, -1],
  H: [41, -2],
  Z: [47.5, -2],
} as const;

export const GUN_DOUBLES_RT = {
  ...LINE,
  QB: [26.5, -5],
  RB: [29.5, -5],
  X: [5.5, -1],
  H: [13, -2],
  Y: [40, -2],
  Z: [47.5, -1],
} as const;
