import { useMatch } from "react-router";
import { Band } from "../Band";
import { authClient } from "../editor/auth-client";
import { named } from "../usage/events";

// The one thing the sample has that a playbook of one's own does not: a band under the header that
// says what the page is and where a playbook of one's own starts. In Edit it also says what
// becomes of a change, since "Saved" there means saved in the page. Someone who is signed in
// already has a place for their own, so they are sent to it. Until the session is known the band
// holds no action, which is a blank for a moment and not a button that changes under the pointer.
export function SampleBand() {
  const { data: session, isPending } = authClient.useSession();
  const isEditing = useMatch("/sample/edit") !== null;

  // Google sends the browser back to Better Auth, which then opens the list of playbooks: a new
  // user chooses a user ID there and finds this same sample offered as their own.
  const signIn = () => {
    void authClient.signIn.social({ provider: "google", callbackURL: "/playbooks" });
  };

  const action = isPending ? undefined : session === null ? (
    <button type="button" onClick={signIn} {...named("sample_band_sign_in")}>
      Make your own
    </button>
  ) : (
    <a href="/playbooks" {...named("sample_band_playbooks")}>
      Go to your playbooks
    </a>
  );

  return (
    <Band tone="info" action={action}>
      This is a sample playbook.{isEditing && " Your changes won't be kept."}
    </Band>
  );
}
