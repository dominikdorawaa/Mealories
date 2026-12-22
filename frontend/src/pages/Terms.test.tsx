import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Terms } from './Terms';
import { setLanguage } from '../i18n';
import { termsOfService } from '../lib/termsOfService';

function renderTerms(entries: string[] = ['/terms']) {
  return render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <Routes>
        <Route path="/terms" element={<Terms />} />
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

describe('Terms', () => {
  it('shows the terms in Polish with the contact address', () => {
    renderTerms();

    expect(heading()).toBe('Regulamin Mealories');
    expect(screen.getByText(/co najmniej 16 lat/)).toBeTruthy();
    expect(screen.getByText(/nie są poradą medyczną/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'kontakt@mealories.com' }).getAttribute('href')).toBe('mailto:kontakt@mealories.com');
  });

  it('shows the terms in the language saved in the app', () => {
    setLanguage('en');

    renderTerms();

    expect(heading()).toBe('Mealories Terms of Service');
    expect(screen.getByText(/at least 16 years old/)).toBeTruthy();
    expect(screen.getByText(/not medical advice/)).toBeTruthy();
  });

  it('links to the privacy policy', () => {
    renderTerms();

    expect(screen.getByRole('link', { name: 'Polityka prywatności' }).getAttribute('href')).toBe('/privacy');
  });

  it('goes back to the previous page', () => {
    renderTerms(['/settings', '/terms']);

    fireEvent.click(screen.getByRole('button', { name: 'Wróć' }));

    expect(screen.getByText('Settings page')).toBeTruthy();
  });

  it('goes to the start page when opened directly', () => {
    renderTerms();

    fireEvent.click(screen.getByRole('button', { name: 'Wróć' }));

    expect(screen.getByText('Home page')).toBeTruthy();
  });

  it('has the same sections in both languages', () => {
    const shape = (language: 'pl' | 'en') =>
      termsOfService(language).sections.map(section => [section.paragraphs?.length, section.items?.length, section.closing?.length]);

    expect(shape('en')).toEqual(shape('pl'));
  });
});
