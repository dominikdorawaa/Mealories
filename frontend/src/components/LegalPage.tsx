import { Link, useLocation, useNavigate } from 'react-router-dom';
import { t } from '../i18n';
import { CONTACT_EMAIL, type LegalDocument } from '../lib/legalDocument';
import { LogoWordmark } from './auth/LogoWordmark';

interface LegalPageProps {
  content: LegalDocument;
  contactLabel: string;
  related: { to: string; label: string };
}

export function LegalPage({ content, contactLabel, related }: LegalPageProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const goBack = () => (location.key === 'default' ? navigate('/') : navigate(-1));

  return (
    <div className="min-h-dvh bg-surface text-on-surface">
      <header className="sticky top-0 z-10 bg-surface/95 backdrop-blur-sm border-b border-outline-variant/30">
        <div className="mx-auto max-w-2xl flex items-center gap-3 px-4 py-3">
          <button
            type="button"
            onClick={goBack}
            className="flex items-center gap-1 rounded-full py-2 pr-3 pl-2 text-sm font-semibold text-on-surface-variant hover:text-primary transition-colors"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[20px]">arrow_back</span>
            {t('privacy.back')}
          </button>
          <LogoWordmark className="ml-auto text-lg" />
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-6 pb-16">
        <h1 className="font-headline text-3xl font-extrabold tracking-tight">{content.title}</h1>
        <p className="mt-2 text-sm text-on-surface-variant">{content.effectiveDate}</p>
        <p className="mt-6 text-base leading-relaxed">{content.intro}</p>

        {content.sections.map(section => (
          <section key={section.title} className="mt-10">
            <h2 className="font-headline text-xl font-bold">{section.title}</h2>
            {section.paragraphs?.map(paragraph => (
              <p key={paragraph} className="mt-3 text-base leading-relaxed">{paragraph}</p>
            ))}
            {section.items && (
              <ul className="mt-3 flex flex-col gap-2 list-disc pl-5 text-base leading-relaxed">
                {section.items.map(item => <li key={item}>{item}</li>)}
              </ul>
            )}
            {section.closing?.map(paragraph => (
              <p key={paragraph} className="mt-3 text-base leading-relaxed">{paragraph}</p>
            ))}
          </section>
        ))}

        <p className="mt-12 text-sm text-on-surface-variant">
          {contactLabel}:{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-primary underline underline-offset-2">{CONTACT_EMAIL}</a>
        </p>
        <Link to={related.to} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-2">
          {related.label}
        </Link>
      </main>
    </div>
  );
}
