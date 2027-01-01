type SwitchProps = {
  /** What the switch turns on and off: "View link", "Invite link", "Play link". */
  readonly label: string;
  /** Null until it is known, which a switch that is read with the people is not at first. */
  readonly isOn: boolean | null;
  readonly isDisabled: boolean;
  readonly onChange: (isOn: boolean) => void;
};

// The state is in words beside the switch, because which end of it is "on" is not something its
// two colors say. The words are for the eye: the switch itself tells a screen reader its state.
// While the state is not known there are no words, so that the dialog never says "off" of a link
// that is on.
export function Switch({ label, isOn, isDisabled, onChange }: SwitchProps) {
  return (
    <>
      {isOn !== null && (
        <span className="switch-state" aria-hidden="true">
          {label} {isOn ? "on" : "off"}
        </span>
      )}
      <button
        type="button"
        role="switch"
        className="switch"
        aria-label={label}
        aria-checked={isOn === true}
        disabled={isDisabled || isOn === null}
        onClick={() => onChange(isOn !== true)}
      />
    </>
  );
}
