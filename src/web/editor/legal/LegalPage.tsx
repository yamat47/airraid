import type { ReactNode } from "react";
import { Link } from "react-router";
import { SiteFooter } from "../SiteFooter";

type LegalPageProps = {
  readonly title: string;
  readonly updatedOn: string;
  readonly children: ReactNode;
};

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" });

// The frame of the privacy policy and the terms: the wordmark, the title with the date of the last
// change, the text, and the footer. The date is written as an ISO day and shown in words.
export function LegalPage({ title, updatedOn, children }: LegalPageProps) {
  return (
    <div className="legal">
      <header className="legal-header">
        <Link to="/" className="wordmark">
          Airraid
        </Link>
      </header>
      <main className="legal-body">
        <h1>{title}</h1>
        <p className="legal-updated">Last updated on {dateFormat.format(new Date(updatedOn))}</p>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
