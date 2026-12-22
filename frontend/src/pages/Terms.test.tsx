import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Terms } from './Terms';
import { setLanguage } from '../i18n';
import { termsOfService } from '../lib/termsOfService';

function renderTerms() {
  return render(
    <MemoryRouter>
      <Terms />
    </MemoryRouter>
  );
}

const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('Terms', () => {
  it('shows the terms in Polish with the contact address', () => {
    renderTerms();

    expect(heading()).toBe('Regulamin Mealories');
    expect(screen.getByText(/co najmniej 16 lat/)).toBeTruthy();
    expect(screen.getByText(/nie są poradą medyczną/)).toBeTruthy();
    expect(screen.getByText(/Więcej, Konto, Usuń konto/)).toBeTruthy();
    expect(screen.getByText(/Publiczne przepisy i produkty zostają w aplikacji bez autora/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'kontakt@mealories.com' }).getAttribute('href')).toBe('mailto:kontakt@mealories.com');
  });

  it('shows the terms in the language saved in the app', () => {
    setLanguage('en');

    renderTerms();

    expect(heading()).toBe('Mealories Terms of Service');
    expect(screen.getByText(/at least 16 years old/)).toBeTruthy();
    expect(screen.getByText(/not medical advice/)).toBeTruthy();
    expect(screen.getByText(/More, Account, Delete account/)).toBeTruthy();
    expect(screen.getByText(/Public recipes and products stay in the app without the author/)).toBeTruthy();
  });

  it('links to the privacy policy', () => {
    renderTerms();

    expect(screen.getByRole('link', { name: 'Polityka prywatności' }).getAttribute('href')).toBe('/privacy');
  });

  it('has the same sections in both languages', () => {
    const shape = (language: 'pl' | 'en') =>
      termsOfService(language).sections.map(section => [parseInt(section.title), section.paragraphs?.length, section.items?.length, section.closing?.length]);

    expect(shape('en')).toEqual(shape('pl'));
  });
});
