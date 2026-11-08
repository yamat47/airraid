type ViewPageProps = {
  readonly token: string;
};

export function ViewPage({ token }: ViewPageProps) {
  return (
    <main className="view">
      <div>
        <h1>Airraid</h1>
        <p>
          The playbook behind <code>{token}</code> appears here once publishing is in place.
        </p>
      </div>
    </main>
  );
}
