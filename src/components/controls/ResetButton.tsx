import Icon from '../icons/Icon';

/** Icon-only "reset to default" button; kept in the layout (invisible) while the value is the default. */
export default function ResetButton({ label, hidden, onReset }: { label: string; hidden: boolean; onReset: () => void }) {
  return (
    <button
      type="button"
      className={hidden ? 'balls-icon-btn invisible' : 'balls-icon-btn'}
      title={`Reset ${label.toLowerCase()}`}
      aria-label={`Reset ${label.toLowerCase()}`}
      tabIndex={hidden ? -1 : 0}
      aria-hidden={hidden}
      onClick={onReset}
    >
      <Icon name="reset" />
    </button>
  );
}
