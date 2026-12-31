import { type Control, named } from "../../usage/events";
import signInWithGoogle from "./google-sign-in-light.png";

type GoogleSignInButtonProps = {
  /** "large" beside the action a page is for, which is as tall. */
  readonly size?: "regular" | "large";
  readonly isDisabled?: boolean;
  /** The name the usage records know this one by, of the several a page can have. */
  readonly control?: Control;
  readonly onClick: () => void;
};

// "Sign in with Google" as Google draws it. Their branding guidelines
// (https://developers.google.com/identity/branding-guidelines) ask for the "G" in its own colors
// on one of three backgrounds, their typeface, and their spacing, and review a consent screen
// against them. A button built from the page's own parts would have to copy each of those, so
// the face of this one is the picture from the bundle the guidelines hand out (the light theme,
// square, at four times its size), scaled as a whole, which the guidelines allow. The picture's
// text is the button's name.
export function GoogleSignInButton({
  size = "regular",
  isDisabled = false,
  control,
  onClick,
}: GoogleSignInButtonProps) {
  return (
    <button
      type="button"
      className={size === "large" ? "google-sign-in google-sign-in-large" : "google-sign-in"}
      disabled={isDisabled}
      onClick={onClick}
      {...(control === undefined ? {} : named(control))}
    >
      <img src={signInWithGoogle} alt="Sign in with Google" width={180} height={40} />
    </button>
  );
}
