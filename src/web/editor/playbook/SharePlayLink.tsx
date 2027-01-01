import { postOnXUrl, sendOnLineUrl } from "../../published/playLink";
import { recordUsage } from "../../usage/usage";

type SharePlayLinkProps = {
  /** The address of the play's page. */
  readonly url: string;
  readonly title: string;
};

// The two places the owner hands a play link to most: a post on X and a chat on LINE. Each opens
// that service's own page in a new tab, with the link in it, and the dialog stays. The page of the
// link does not have them: its reader came for the play ("Play links" in docs/design.md).
export function SharePlayLink({ url, title }: SharePlayLinkProps) {
  return (
    <>
      <a
        className="button button-small"
        href={postOnXUrl(url, title)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => recordUsage({ name: "play_link_shared", to: "x" })}
      >
        Post on X
      </a>
      <a
        className="button button-small"
        href={sendOnLineUrl(url)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => recordUsage({ name: "play_link_shared", to: "line" })}
      >
        Send on LINE
      </a>
    </>
  );
}
