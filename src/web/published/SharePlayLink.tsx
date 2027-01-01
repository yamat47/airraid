import { recordUsage } from "../usage/usage";
import { postOnXUrl, sendOnLineUrl } from "./playLink";

type SharePlayLinkProps = {
  /** The address of the play's page. */
  readonly url: string;
  readonly title: string;
  /** The class of each of the two, which the page they stand on draws as its own buttons. */
  readonly className: string;
};

// The two places a play link is handed to most: a post on X and a chat on LINE. Each opens that
// service's own page in a new tab, with the link in it, and the page here stays.
export function SharePlayLink({ url, title, className }: SharePlayLinkProps) {
  return (
    <>
      <a
        className={className}
        href={postOnXUrl(url, title)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => recordUsage({ name: "play_link_shared", to: "x" })}
      >
        Post on X
      </a>
      <a
        className={className}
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
