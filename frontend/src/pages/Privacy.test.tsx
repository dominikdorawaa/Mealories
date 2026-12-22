import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Privacy } from './Privacy';
import { setLanguage } from '../i18n';
import { CONTACT_EMAIL } from '../lib/legalDocument';
import { privacyPolicy } from '../lib/privacyPolicy';

function renderPrivacy(entries: string[] = ['/privacy'], index = entries.length - 1) {
  return render(
    <MemoryRouter initialEntries={entries} initialIndex={index}>
      <Routes>
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/" element={<p>Home page</p>} />
        <Route path="/settings" element={<p>Settings page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('Privacy', () => {
  it('shows the whole policy in the app language', () => {
    renderPrivacy();

    expect(heading()).toBe('Polityka prywatności Mealories');
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(privacyPolicy('pl').sections.length);
    expect(screen.getByText(/Administratorem danych jest Mealories\./)).toBeTruthy();
    expect(screen.getByRole('link', { name: CONTACT_EMAIL }).getAttribute('href')).toBe(`mailto:${CONTACT_EMAIL}`);
  });

  it('links to the terms of service', () => {
    renderPrivacy();

    expect(screen.getByRole('link', { name: 'Regulamin' }).getAttribute('href')).toBe('/terms');
  });

  it('uses the language saved in the app', () => {
    setLanguage('en');

    renderPrivacy();

    expect(heading()).toBe('Mealories Privacy Policy');
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
  });

  it('opens in the app language even with a language in the link', () => {
    renderPrivacy(['/privacy?lang=en']);

    expect(heading()).toBe('Polityka prywatności Mealories');
    expect(screen.queryByRole('button', { name: 'English' })).toBeNull();
  });

  it('goes back to the previous page', () => {
    renderPrivacy(['/settings', '/privacy']);

    fireEvent.click(screen.getByRole('button', { name: 'Wróć' }));

    expect(screen.getByText('Settings page')).toBeTruthy();
  });

  it('goes to the start page when opened directly', () => {
    renderPrivacy();

    fireEvent.click(screen.getByRole('button', { name: 'Wróć' }));

    expect(screen.getByText('Home page')).toBeTruthy();
  });

  it('has the same sections in both languages', () => {
    const polish = privacyPolicy('pl').sections;
    const english = privacyPolicy('en').sections;

    expect(english).toHaveLength(polish.length);
    english.forEach((section, index) => {
      expect(section.items?.length).toBe(polish[index].items?.length);
      expect(section.paragraphs?.length).toBe(polish[index].paragraphs?.length);
      expect(section.closing?.length).toBe(polish[index].closing?.length);
    });
  });
});
