import { type ReactNode, useRef } from "react";
import { Navigate, useLocation } from "react-router";
import { named, section } from "../../usage/events";
import { useSectionViews } from "../../usage/useSectionViews";
import { useDocumentTitle } from "../../useDocumentTitle";
import { authClient } from "../auth-client";
import { SiteFooter } from "../SiteFooter";
import { GoogleSignInButton } from "../ui/GoogleSignInButton";
import { InAppBrowserNotice } from "../ui/InAppBrowserNotice";
import { DrawingVideo } from "./landing/DrawingVideo";
import drawFormation from "./landing/draw-formation.webp";
import drawPlay from "./landing/draw-play.webp";
import drawTemplate from "./landing/draw-template.webp";
import editor from "./landing/editor.webp";
import editorPhone from "./landing/editor-phone.webp";
import phoneEnlarged from "./landing/phone-enlarged.webp";
import phoneFirstPlay from "./landing/phone-first-play.webp";
import phoneOverview from "./landing/phone-overview.webp";
import phonePlay from "./landing/phone-play.webp";
import "./landing/landing.css";

/** What a redirect to the landing page carries in the location's state. */
export type LandingState = {
  /** The address a signed-out visitor asked for, behind the session (RequireSession). */
  readonly askedFor: string;
};

// The state of a location is whatever the history entry holds, so it is read as unknown. Only a
// path on this site is taken, and only one Better Auth accepts as callbackURL: it refuses the
// sign-in over any other, and the button would do nothing. That leaves out a backslash, which a
// mangled link can carry in its query or hash (a browser encodes the control characters Better
// Auth also refuses). Such an address gives way to the list.
function readAskedFor(state: unknown): string | null {
  if (typeof state !== "object" || state === null || !("askedFor" in state)) return null;
  const { askedFor } = state;
  if (typeof askedFor !== "string") return null;
  const isOwnPath = askedFor.startsWith("/") && !askedFor.startsWith("//");
  return isOwnPath && !askedFor.includes("\\") ? askedFor : null;
}

// The two ways on from the page. The sample comes first: it asks for nothing, and it is the
// application itself. It is an entry of its own (sample.html), so the link is a load and not the
// router's.
function WaysIn({
  place,
  isPending,
  onSignIn,
  note,
}: {
  /** Which of the page's two this is, for the usage records. */
  readonly place: "hero" | "closing";
  readonly isPending: boolean;
  readonly onSignIn: () => void;
  readonly note: string;
}) {
  return (
    <div className="landing-ways-in">
      <InAppBrowserNotice />
      <div className="landing-ways-in-buttons">
        <a
          className="button button-primary button-large landing-sample"
          href="/sample"
          {...named(`landing_${place}_sample`)}
        >
          Try the sample playbook
        </a>
        <GoogleSignInButton
          size="large"
          isDisabled={isPending}
          control={`landing_${place}_sign_in`}
          onClick={onSignIn}
        />
      </div>
      <p className="landing-note">{note}</p>
    </div>
  );
}

function Phone({
  src,
  alt,
  caption,
  isTurned = false,
}: {
  readonly src: string;
  readonly alt: string;
  readonly caption?: string;
  readonly isTurned?: boolean;
}) {
  return (
    <figure className={isTurned ? "landing-phone landing-phone-turned" : "landing-phone"}>
      {caption !== undefined && <figcaption>{caption}</figcaption>}
      <div className="landing-phone-body">
        <img
          src={src}
          alt={alt}
          width={isTurned ? 750 : 390}
          height={isTurned ? 342 : 664}
          loading="lazy"
        />
      </div>
    </figure>
  );
}

// A team's chat, drawn and not photographed: the same week told twice, once with a file for every
// fix and once with the link.
function TeamChat({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="landing-chat" role="img" aria-label={label}>
      <p className="landing-chat-name">Team chat</p>
      {children}
    </div>
  );
}

const STEPS: ReadonlyArray<readonly [src: string, alt: string, caption: string]> = [
  [
    drawTemplate,
    "A new play offering 2 templates to start from",
    "Start from a formation you saved,",
  ],
  [
    drawFormation,
    "The offense and the defense in place on the field, with no lines yet",
    "against the front you expect,",
  ],
  [drawPlay, "The finished pass play: routes, blocks, and a read in blue", "and draw the play."],
];

const QUESTIONS: ReadonlyArray<readonly [question: string, answer: string]> = [
  ["What does it cost?", "Nothing during launch. If that changes, we'll tell you before it does."],
  ["Can I draw in the sample?", "Yes, without an account. Nothing you draw there is kept."],
  [
    "Who has to sign in?",
    "Whoever edits, with Google. Viewers open the link and sign in to nothing.",
  ],
  ["Does it draw the defense too?", "Yes. Both sides of the ball are on one field."],
  [
    "Can I bring in my slides?",
    "No. Plays are redrawn here. Save your formations as templates first, and the rest goes quicker.",
  ],
  [
    "Can we get our plays out?",
    "Any time. The whole playbook as a PDF, or one play's diagram as a PNG.",
  ],
  ["Does it handle film?", "No. Playbook only."],
  [
    "What if I delete the wrong play?",
    "It stays in the Trash for 30 days, and you can restore it.",
  ],
  ["Can we write in Japanese?", "Yes, for titles and notes. The screens are in English for now."],
  [
    "Can I draw on a phone?",
    "Yes, with a finger. 2 fingers zoom into the field. A whole playbook is still quicker on a computer.",
  ],
];

/** What the page is named, which the HTML written at build time carries too (prerender.tsx). */
export const LANDING_TITLE = "A playbook editor for American football";

export function Landing() {
  useDocumentTitle(LANDING_TITLE);
  const { data: session, isPending } = authClient.useSession();
  const location = useLocation();
  const pageRef = useRef<HTMLDivElement>(null);
  useSectionViews(pageRef);

  if (session !== null && !isPending) return <Navigate to="/playbooks" replace />;

  // Google sends the browser back to /api/auth/callback/google, and Better Auth then redirects to
  // callbackURL: the page the visitor asked for before they were sent here, or the list.
  const signIn = () => {
    void authClient.signIn.social({
      provider: "google",
      callbackURL: readAskedFor(location.state) ?? "/playbooks",
    });
  };

  return (
    <div className="landing" ref={pageRef}>
      <header className="landing-hero" {...section("hero")}>
        <div className="landing-frame">
          <div className="landing-topbar">
            <span className="wordmark">AirRaid</span>
            <button
              type="button"
              className="button button-small"
              onClick={signIn}
              disabled={isPending}
              {...named("landing_top_sign_in")}
            >
              Sign in
            </button>
          </div>
          <div className="landing-hero-words">
            <h1>A 12-yard route is drawn 12 yards deep.</h1>
            <p className="landing-lede">
              AirRaid is a playbook editor for American football. Offense and defense share one
              field measured in real yards, so the distance between a route and the defender
              covering it is the real one. When the week's plays are ready you publish them, and the
              team reads them on a phone at the link they already have.
            </p>
            <WaysIn
              place="hero"
              isPending={isPending}
              onSignIn={signIn}
              note="No account needed, and you can draw in the sample. AirRaid is free during launch. If the price goes up, we'll tell you before it does."
            />
          </div>
          <div className="landing-screens">
            <div className="landing-window">
              <picture>
                <source media="(width < 40rem)" srcSet={editorPhone} width={390} height={664} />
                <img
                  src={editor}
                  alt="Edit in AirRaid: a pass play drawn on the field, and its notes"
                  width={1180}
                  height={760}
                  fetchPriority="high"
                />
              </picture>
            </div>
            <Phone
              src={phonePlay}
              alt="The same play on a phone: the diagram, and the assignments under it"
            />
          </div>
        </div>
      </header>

      <main>
        <section className="landing-band landing-band-ground" {...section("drawing")}>
          <div className="landing-frame">
            <h2>An editor that knows what a route is.</h2>
            <div className="landing-drawing">
              <div className="landing-drawing-points">
                <h3>Measured in real yards.</h3>
                <p>
                  Every point snaps to the half yard, so splits and depths are the real ones. Routes
                  that end up too close are visible before practice.
                </p>
                <h3>Both sides of the ball.</h3>
                <p>
                  The defense is on the same field, so the front, the coverage, and the play against
                  them are one picture.
                </p>
              </div>
              <div>
                <DrawingVideo />
                <ol className="plain-list landing-steps">
                  {STEPS.map(([src, alt, caption]) => (
                    <li key={caption}>
                      <img
                        className="landing-picture"
                        src={src}
                        alt={alt}
                        width={700}
                        height={520}
                        loading="lazy"
                      />
                      <p>{caption}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </section>

        <section className="landing-band" {...section("publishing")}>
          <div className="landing-frame">
            <h2>Fix a play without sending the playbook again.</h2>
            <p className="landing-band-lede">
              Drafts stay private, and a play you hide stays out of the published version. When you
              publish, the link the team already has opens the new version.
            </p>
            <div className="landing-weeks">
              <div className="landing-week">
                <h3>With PDFs</h3>
                <TeamChat label="A team chat with 3 versions of one PDF">
                  <p className="landing-chat-message">This week's playbook</p>
                  <p className="landing-chat-file">Playbook_week3.pdf</p>
                  <p className="landing-chat-message">Fixed Y-Cross. Use this one.</p>
                  <p className="landing-chat-file">Playbook_week3_v2.pdf</p>
                  <p className="landing-chat-message">One more fix, sorry.</p>
                  <p className="landing-chat-file">Playbook_week3_v3.pdf</p>
                </TeamChat>
                <p>3 files in the chat. One of them is right.</p>
              </div>
              <div className="landing-week landing-week-with-link">
                <h3>With AirRaid</h3>
                <TeamChat label="A team chat with one link to the playbook">
                  <p className="landing-chat-message">
                    This week's playbook
                    <br />
                    <span>airraid.yamat47.me/v/rUz…</span>
                  </p>
                  <p className="landing-chat-message">Fixed Y-Cross. Same link.</p>
                  <p className="landing-chat-message">One more fix. Same link.</p>
                </TeamChat>
                <p>You still tell them what changed. There's nothing to attach.</p>
              </div>
            </div>

            <h2 className="landing-next" {...section("reading")}>
              One play per screen.
            </h2>
            <p className="landing-band-lede">
              The link opens in a phone's browser with no account and no app. Each play fills the
              screen with its assignments underneath. The label a line starts with, like "QB:", is
              in bold, so each position finds its line.
            </p>
            <div className="landing-phones">
              <Phone
                src={phoneOverview}
                alt="A playbook on a phone: tags to narrow by, then every play as a small diagram over its number and title"
                caption="The whole playbook, or only the plays with one tag"
              />
              <Phone
                src={phoneFirstPlay}
                alt="One play on a phone: the diagram, its tags, and the assignments under it"
                caption="One play, and who does what"
              />
              <Phone
                src={phoneEnlarged}
                alt="The diagram of a play filling a phone held sideways"
                caption="Tap the diagram to see it full screen"
                isTurned
              />
            </div>
          </div>
        </section>

        <section className="landing-band landing-band-ground" {...section("also")}>
          <div className="landing-frame landing-also">
            <div>
              <h2>Split the work.</h2>
              <p>
                When 2 of you change the same play, neither edit is lost. Yours is kept as a copy
                beside the other.
              </p>
            </div>
            <div>
              <h2>Keep it from the other team.</h2>
              <p>
                Replace a link that leaked and the old one stops opening. A password is optional.
              </p>
            </div>
            <div>
              <h2>Wednesday's practice is red zone.</h2>
              <p>Tag the plays for it, and the team filters the playbook down to those 8.</p>
            </div>
            <div>
              <h2>It prints as a binder.</h2>
              <p>
                One play per page with its assignments, and an index of every play at the front.
              </p>
            </div>
          </div>
        </section>

        <section className="landing-band landing-band-ground" {...section("questions")}>
          <div className="landing-frame">
            <h2>Questions</h2>
            <dl className="landing-questions">
              {QUESTIONS.map(([question, answer]) => (
                <div key={question}>
                  <dt>{question}</dt>
                  <dd>{answer}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="landing-band" {...section("closing")}>
          <div className="landing-frame landing-closing">
            <h2>Start with this week's plays.</h2>
            <WaysIn
              place="closing"
              isPending={isPending}
              onSignIn={signIn}
              note="Free during launch."
            />
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
