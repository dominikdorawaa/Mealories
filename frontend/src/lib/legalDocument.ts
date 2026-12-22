export const CONTACT_EMAIL = 'kontakt@mealories.com';

export interface LegalSection {
  title: string;
  paragraphs?: string[];
  items?: string[];
  closing?: string[];
}

export interface LegalDocument {
  title: string;
  effectiveDate: string;
  intro: string;
  sections: LegalSection[];
}
