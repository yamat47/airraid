import type { ReactNode } from "react";
import { Link } from "react-router";
import { useDocumentTitle } from "../../useDocumentTitle";
import { SiteFooter } from "../SiteFooter";

type LegalPageProps = {
  readonly title: string;
  readonly updatedOn: string;
  readonly children: ReactNode;
};

// The frame of the privacy policy and the terms: the wordmark, the title with the date of the last
// change, the text, and the footer. The date is written as an ISO day and shown as every other day is
// ("2027/01/01"), by its own digits: read as a time, it would be the day before west of UTC.
export function LegalPage({ title, updatedOn, children }: LegalPageProps) {
  useDocumentTitle(title);
  return (
    <div className="legal">
      <header className="legal-header">
        <Link to="/" className="wordmark">
          AirRaid
        </Link>
      </header>
      <main className="legal-body">
        <h1>{title}</h1>
        <p className="legal-updated">Last updated on {updatedOn.replaceAll("-", "/")}</p>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
