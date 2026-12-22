import { LegalPage } from '../components/LegalPage';
import { getLanguage, t } from '../i18n';
import { privacyPolicy } from '../lib/privacyPolicy';

export function Privacy() {
  return (
    <LegalPage
      content={privacyPolicy(getLanguage())}
      contactLabel={t('privacy.contact')}
      related={{ to: '/terms', label: t('terms.link') }}
    />
  );
}
