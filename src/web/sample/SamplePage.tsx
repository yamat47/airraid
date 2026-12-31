import { use } from "react";
import { useNavigate } from "react-router";
import { useRouterPlayNavigation } from "../editor/playbook/useRouterPlayNavigation";
import { PageLoading } from "../PageLoading";
import { NO_NAVIGATION } from "../published/noNavigation";
import { PublishedPlaybook } from "../published/PublishedPlaybook";
import type { PublishedLinks } from "../published/types";
import { ViewerHeader } from "../published/ViewerHeader";
import { useDocumentTitle } from "../useDocumentTitle";
import { SampleBand } from "./SampleBand";
import { startSample } from "./startSample";
import { type PublishedSample, usePublishedSample } from "./usePublishedSample";

const OVERVIEW_PATH = "/sample";
const PRINT_PATH = "/sample/print";

type SamplePageProps = {
  readonly layout: "screen" | "print";
};

// /sample and /sample/print: the published version of the sample playbook as a viewer of a view
// link sees it, for anyone, without an account ("The sample" in docs/design.md). The page waits
// here for the sample to start; when that fails, the route's error screen says so.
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
    <div className="sample-page">
      <SampleBand />
      <PublishedPlaybook
        title={title}
        snapshot={snapshot}
        layout="screen"
        links={links}
        navigation={navigation}
        overviewHeader={
          <ViewerHeader title={title} snapshot={snapshot} printHref={PRINT_PATH} links={links} />
        }
        playTitleLevel="h1"
        onImageError={() => {}}
      />
    </div>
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
    <main className="view-notice">
      <h1>Couldn't load the sample</h1>
      <p>
        Reload the page to try again, or go to <a href="/">AirRaid</a>.
      </p>
    </main>
  );
}
