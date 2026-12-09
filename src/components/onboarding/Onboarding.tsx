interface OnboardingProps {
  open: boolean;
  onDismiss: () => void;
}

export default function Onboarding({ open, onDismiss }: OnboardingProps) {
  return (
    <div
      id="onboard"
      className={open ? 'overlay' : 'overlay hidden'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismiss();
      }}
    >
      <div className="onboard-card">
        <h2>Welcome to the Balls engine</h2>
        <ul>
          <li>Drag on the canvas to shove the balls</li>
          <li>
            <strong>HOP!</strong> launches every ball
          </li>
          <li>
            <kbd>Space</kbd> pauses &middot; <kbd>R</kbd> resets
          </li>
          <li>
            <kbd>Ctrl</kbd>+<kbd>K</kbd> opens the command palette
          </li>
        </ul>
        <button id="onboard-dismiss" className="primary" type="button" onClick={onDismiss}>
          Let&apos;s bounce!
        </button>
      </div>
    </div>
  );
}
