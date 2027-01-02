type TermsCheckProps = {
  readonly isChecked: boolean;
  readonly onChange: (isChecked: boolean) => void;
};

// The box a user ticks to agree to the terms of use and the privacy policy. The two open in
// another tab: the screen around the box holds what the user chose so far, and a link that left
// it would lose that.
export function TermsCheck({ isChecked, onChange }: TermsCheckProps) {
  return (
    <label className="terms-check">
      <input
        type="checkbox"
        className="terms-check-box"
        checked={isChecked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        I agree to the{" "}
        <a href="/terms" target="_blank" rel="noreferrer">
          terms of use
        </a>{" "}
        and the{" "}
        <a href="/privacy" target="_blank" rel="noreferrer">
          privacy policy
        </a>
        .
      </span>
    </label>
  );
}
