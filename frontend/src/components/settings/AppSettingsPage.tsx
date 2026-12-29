import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { rememberPage } from '../../lib/pageReturn';
import { getLanguage, LANGUAGE_OPTIONS, setLanguage, t, type Language } from '../../i18n';
import { ProductDataAttribution } from '../ProductDataAttribution';
import { ConfirmSheet } from '../ConfirmSheet';
import { api } from '../../lib/apiClient';
import { useAppData } from '../../lib/AppDataContext';
import { clearOnboardingDraft } from '../../lib/onboardingDraft';
import { ChoiceList } from './ChoiceList';
import { SelectRow } from './SelectRow';
import { ShowTipsAgain } from './ShowTipsAgain';
import { SettingsGroup, SettingsPage, SettingsRow, SettingsSectionLabel } from './SettingsUi';
import { formatLongDate, readHeightUnit, storeHeightUnit, type HeightUnit } from './settingsFormat';

type AppSettingsPageProps = {
  depth: number;
  onBack: () => void;
};

export function AppSettingsPage({ depth, onBack }: AppSettingsPageProps) {
  const [heightUnit, setHeightUnit] = useState<HeightUnit>(readHeightUnit);
  const [language, setChosenLanguage] = useState<Language>(getLanguage);
  const [savingLanguage, setSavingLanguage] = useState(false);
  const [languageFailed, setLanguageFailed] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, applyProfile, saveProfile } = useAppData();
  const [kitchenFractions, setKitchenFractions] = useState<boolean>(profile?.kitchen_fractions !== false);
  const [amountFormatFailed, setAmountFormatFailed] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawFailed, setWithdrawFailed] = useState(false);
  const consentGivenAt: string | null = profile?.health_consent_at ?? null;

  const withdrawConsent = async () => {
    setWithdrawing(true);
    setWithdrawFailed(false);
    let updated: unknown;
    try {
      updated = await api.profile.withdrawHealthConsent();
    } catch {
      setWithdrawing(false);
      setConfirmWithdraw(false);
      setWithdrawFailed(true);
      return;
    }
    clearOnboardingDraft();
    applyProfile(updated);
    navigate('/onboarding');
  };

  const chooseAmountFormat = async (fractions: boolean) => {
    const previous = kitchenFractions;
    setKitchenFractions(fractions);
    setAmountFormatFailed(false);
    try {
      await saveProfile({ kitchen_fractions: fractions });
    } catch {
      setKitchenFractions(previous);
      setAmountFormatFailed(true);
    }
  };

  const chooseLanguage = async (next: Language) => {
    const previous = language;
    setChosenLanguage(next);
    setLanguageFailed(false);
    setSavingLanguage(true);
    try {
      await api.account.saveLanguage(next);
      setLanguage(next);
    } catch {
      setChosenLanguage(previous);
      setLanguageFailed(true);
    }
    setSavingLanguage(false);
  };

  const openLegalPage = (path: string) => {
    rememberPage(location.key, ['app']);
    navigate(path);
  };

  return (
    <SettingsPage title={t('settings.app')} onBack={onBack} depth={depth}>
      <SettingsSectionLabel>{t('settings.units.height')}</SettingsSectionLabel>
      <ChoiceList
        label={t('settings.units.height')}
        value={heightUnit}
        options={[
          { value: 'cm', label: t('settings.units.cm') },
          { value: 'ft', label: t('settings.units.ft') },
        ]}
        onChange={unit => {
          storeHeightUnit(unit);
          setHeightUnit(unit);
        }}
      />

      <SettingsSectionLabel>{t('settings.units.amounts')}</SettingsSectionLabel>
      <ChoiceList
        label={t('settings.units.amounts')}
        value={kitchenFractions ? 'fractions' : 'decimals'}
        options={[
          { value: 'fractions', label: t('settings.units.fractions') },
          { value: 'decimals', label: t('settings.units.decimals') },
        ]}
        onChange={format => void chooseAmountFormat(format === 'fractions')}
      />
      {amountFormatFailed && <p role="alert" className="mt-2 px-1 text-[13px] text-error">{t('settings.saveFailed')}</p>}

      <SettingsSectionLabel>{t('settings.app.languages')}</SettingsSectionLabel>
      <SettingsGroup>
        <SelectRow
          label={t('settings.app.language')}
          value={language}
          options={LANGUAGE_OPTIONS}
          onChange={next => void chooseLanguage(next)}
          disabled={savingLanguage}
        />
      </SettingsGroup>
      {languageFailed && <p role="alert" className="mt-2 px-1 text-[13px] text-error">{t('settings.saveFailed')}</p>}

      <SettingsSectionLabel>{t('settings.privacy')}</SettingsSectionLabel>
      <SettingsGroup>
        {consentGivenAt && (
          <SettingsRow
            label={t('settings.privacy.healthConsent')}
            value={t('settings.privacy.healthConsentGiven', { date: formatLongDate(new Date(consentGivenAt)) })}
          />
        )}
        <SettingsRow label={t('privacy.link')} onClick={() => openLegalPage('/privacy')} />
        <SettingsRow label={t('terms.link')} onClick={() => openLegalPage('/terms')} />
        {consentGivenAt && <SettingsRow label={t('settings.privacy.withdraw')} onClick={() => setConfirmWithdraw(true)} danger />}
      </SettingsGroup>
      {withdrawFailed && <p role="alert" className="mt-2 px-1 text-[13px] text-error">{t('settings.privacy.withdrawFailed')}</p>}
      <div className="mt-10">
        <ProductDataAttribution />
      </div>
      <ShowTipsAgain />
      {confirmWithdraw && (
        <ConfirmSheet
          title={t('settings.privacy.withdrawTitle')}
          description={t('settings.privacy.withdrawText')}
          confirmLabel={t('settings.privacy.withdrawConfirm')}
          busy={withdrawing}
          onConfirm={() => void withdrawConsent()}
          onCancel={() => setConfirmWithdraw(false)}
        />
      )}
    </SettingsPage>
  );
}
