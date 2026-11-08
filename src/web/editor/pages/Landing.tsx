export function Landing() {
  return (
    <main className="landing">
      <div>
        <h1>Airraid</h1>
        <p>
          Gather your plays into a playbook, work on it with your staff, and hand it to the players
          as a link or a PDF.
        </p>
        {/* Google sign-in arrives with Better Auth (docs/plans/todo.md, Phase 2). */}
        <button type="button" className="button" disabled>
          Sign in with Google
        </button>
      </div>
    </main>
  );
}
