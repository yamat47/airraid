import { createContext, use } from "react";
import type { Profile } from "../../../shared/api";

/** The profile of a user who has chosen their user ID, which is every user past the welcome screen. */
export type ChosenProfile = Profile & { readonly handle: string };

type ProfileContextValue = {
  readonly profile: ChosenProfile;
  /** Takes the profile the Worker answered after a change, so the header shows it at once. */
  readonly setProfile: (profile: Profile) => void;
};

export const ProfileContext = createContext<ProfileContextValue | null>(null);

export function useProfile(): ProfileContextValue {
  const value = use(ProfileContext);
  if (value === null) throw new Error("useProfile is called outside ProfileGate");
  return value;
}
