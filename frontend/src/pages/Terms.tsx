import { LegalPage } from '../components/LegalPage';
import { getLanguage, t } from '../i18n';
import { termsOfService } from '../lib/termsOfService';

export function Terms() {
  return (
    <LegalPage
      content={termsOfService(getLanguage())}
      contactLabel={t('terms.contact')}
      related={{ to: '/privacy', label: t('privacy.link') }}
    />
  );
}
