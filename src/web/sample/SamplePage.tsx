import { use } from "react";
import { Link, useNavigate } from "react-router";
import { useRouterPlayNavigation } from "../editor/playbook/useRouterPlayNavigation";
import { PageLoading } from "../PageLoading";
import { describePlayCount, formatDay } from "../published/format";
import { NO_NAVIGATION } from "../published/noNavigation";
import { PublishedPlaybook } from "../published/PublishedPlaybook";
import type { PublishedLinks } from "../published/types";
import { useDocumentTitle } from "../useDocumentTitle";
import { SampleNotice } from "./SampleNotice";
import { startSample } from "./startSample";
import { type PublishedSample, usePublishedSample } from "./usePublishedSample";

const OVERVIEW_PATH = "/sample";
const PRINT_PATH = "/sample/print";

type SamplePageProps = {
  readonly layout: "screen" | "print";
};

// /sample and /sample/print: the published version of the sample playbook, for anyone, without an
// account ("The sample" in docs/design.md). It is laid out as View is for someone who is signed
// in: the application's header, then what is published. The page waits here for the sample to
// start; when that fails, the route's error screen says so.
export function SamplePage({ layout }: SamplePageProps) {
  const { playbookId } = use(startSample());
  const state = usePublishedSample(playbookId);

  switch (state.status) {
    case "loading":
      return <PageLoading />;
    case "failed":
      return <SampleFailed />;
    case "ready":
      return layout === "print" ? (
        <SamplePrint published={state} />
      ) : (
        <SampleScreen published={state} />
      );
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

// The pages of the sample are one document: a load would start the sample over, so a link
// between them goes through the router.
function useSampleLinks(published: PublishedSample): PublishedLinks {
  const navigate = useNavigate();
  return {
    imageUrl: published.imageUrl,
    overviewHref: OVERVIEW_PATH,
    follow: (href) => void navigate(href),
  };
}

type SampleLayoutProps = {
  readonly published: PublishedSample;
};

function SampleScreen({ published }: SampleLayoutProps) {
  const { title, snapshot } = published;
  useDocumentTitle(title);
  const links = useSampleLinks(published);
  const navigation = useRouterPlayNavigation();

  return (
    <>
      <header className="app-header">
        <nav className="app-header-path" aria-label="Breadcrumb">
          {/* Out of the sample, so a load and not the router: the home page is the editor's. */}
          <a href="/" className="app-header-brand" aria-label="AirRaid, home">
            AirRaid
          </a>
          <span className="app-header-separator" aria-hidden="true">
            /
          </span>
          <h1 className="header-title">{title}</h1>
        </nav>
        {/* The one action stands where the account does on a signed-in page, at the end of the
            row, so that a phone keeps the header to one row. */}
        <Link to={PRINT_PATH} className="button button-small">
          PDF
        </Link>
      </header>
      <div className="published-page">
        {/* An open play has the page to itself, as it has for a viewer. */}
        {navigation.openPlayId === null && <SampleNotice />}
        <PublishedPlaybook
          title={title}
          snapshot={snapshot}
          layout="screen"
          links={links}
          navigation={navigation}
          overviewHeader={
            <p className="published-meta">
              {describePlayCount(snapshot.items.length)}, published{" "}
              {formatDay(snapshot.publishedAt)}
            </p>
          }
          playTitleLevel="h2"
          onImageError={() => {}}
        />
      </div>
    </>
  );
}

function SamplePrint({ published }: SampleLayoutProps) {
  const { title, snapshot } = published;
  // The title is also what the browser names the file of a print to PDF after.
  useDocumentTitle(title);
  const links = useSampleLinks(published);

  return (
    <PublishedPlaybook
      title={title}
      snapshot={snapshot}
      layout="print"
      links={links}
      navigation={NO_NAVIGATION}
      overviewHeader={null}
      playTitleLevel="h2"
      onImageError={() => {}}
    />
  );
}

/** What the page shows when the sample did not start or could not be read. */
export function SampleFailed() {
  useDocumentTitle("Sample playbook");
  return (
    <main className="field-screen">
      <div>
        <h1>AirRaid</h1>
        <p>Couldn't load the sample. Reload to try again.</p>
        <button
          type="button"
          className="button button-primary"
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      </div>
    </main>
  );
}
