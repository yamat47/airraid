import { use } from "react";
import { Outlet } from "react-router";
import type { Profile } from "../../shared/api";
import { SAMPLE_USER } from "../../shared/sample";
import { type PlaybookPlace, PlaybookPlaceContext } from "../editor/playbook/place";
import { type ChosenProfile, ProfileContext } from "../editor/profile/ProfileContext";
import { ConfirmProvider } from "../editor/ui/Confirm";
import { useDocumentTitle } from "../useDocumentTitle";
import { SampleBand } from "./SampleBand";
import { startSample } from "./startSample";

// Who the screens take to be signed in, where one asks: the user the sample's API answers as.
const SAMPLE_PROFILE: ChosenProfile = { ...SAMPLE_USER, providers: [], termsAgreement: "current" };

// Nothing in the sample changes a profile.
function ignoreProfile(_: Profile): void {}

// The sample as a place for the pages of a playbook ("The sample" in docs/design.md): the page
// of a playbook and the print layout are the application's own, at the sample's addresses, about its one
// playbook. Nobody is signed in, the band says what the page is, and what the roles table closes
// in a sample is closed. The pages wait here for the sample to start; when that fails, the
// route's error screen says so.
export function SampleFrame() {
  const { playbookId } = use(startSample());
  const place: PlaybookPlace = {
    kind: "sample",
    playbookId,
    viewPath: () => "/sample",
    editPath: () => "/sample/edit",
    printPath: () => "/sample/print",
    isSignedIn: false,
    band: <SampleBand />,
  };

  return (
    <PlaybookPlaceContext value={place}>
      <ProfileContext value={{ profile: SAMPLE_PROFILE, setProfile: ignoreProfile }}>
        <ConfirmProvider>
          <Outlet />
        </ConfirmProvider>
      </ProfileContext>
    </PlaybookPlaceContext>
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
