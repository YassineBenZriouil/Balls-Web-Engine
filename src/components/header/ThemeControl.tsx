import Icon, { type IconName } from '../icons/Icon';
import { setThemeChoice, useTheme, type ThemeChoice } from '../theme/theme';

const OPTIONS: readonly { value: ThemeChoice; label: string; icon: IconName }[] = [
  { value: 'dark', label: 'Dark', icon: 'moon' },
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'system', label: 'Auto', icon: 'auto' },
];

/** Dark / Light / Auto segmented control (native radios keep arrow-key behaviour). */
export default function ThemeControl() {
  const { choice } = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className="balls-seg">
      {OPTIONS.map((o) => {
        const checked = o.value === choice;
        return (
          <label key={o.value} className={checked ? 'is-active' : undefined} title={o.label + ' theme'}>
            <input
              type="radio"
              name="theme"
              value={o.value}
              checked={checked}
              aria-label={o.label}
              className="sr-only"
              onChange={() => {
                setThemeChoice(o.value);
              }}
            />
            <Icon name={o.icon} />
            <span className="max-[760px]:sr-only">{o.label}</span>
          </label>
        );
      })}
    </div>
  );
}
