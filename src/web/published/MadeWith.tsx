import { named } from "../usage/events";

type MadeWithProps = {
  /** What was handed on, which the link names as the source of the visit. */
  readonly from: "view_link" | "pdf" | "play_link";
};

// "Made with", the mark, and the name, as the exported PNG has them in its corner (exportPng.ts):
// a playbook reaches people who never saw the service, and this tells them what it was made in.
// It leads to the landing page, which is another entry, so the link is a load.
export function MadeWith({ from }: MadeWithProps) {
  return (
    <a
      className="made-with"
      href={`/?utm_source=${from}&utm_medium=made_with`}
      {...named(`made_with_${from}`)}
    >
      <span className="made-with-lead">Made with</span>{" "}
      <span className="made-with-name">AirRaid</span>
    </a>
  );
}
