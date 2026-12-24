import { LOCALES, type Locale } from '../i18n';
import { useI18n } from '../i18n/react';
import { updateSettings } from '../settings';

/** Language selector; each language is named in itself so anyone can find their own. */
export function LanguagePicker({ compact = false }: { compact?: boolean }) {
  const { settings, ui } = useI18n();
  return (
    <label className={`language-picker${compact ? ' compact' : ''}`}>
      <span>{ui('settings.language')}</span>
      <select value={settings.locale} onChange={(event) => updateSettings({ locale: event.target.value as Locale })}>
        {LOCALES.map((item) => (
          <option key={item.code} value={item.code} lang={item.code}>{item.name}</option>
        ))}
      </select>
    </label>
  );
}
