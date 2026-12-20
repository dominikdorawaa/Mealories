import { createContext, useContext } from 'react';

interface FeatureTipRules {
  after?: FeatureTipId;
  whileTyping?: boolean;
  isCard?: boolean;
  isNextStep?: boolean;
}

export type FeatureTipId =
  | 'plan-copy-day'
  | 'plan-day-summary'
  | 'plan-move-meal'
  | 'recipes-share'
  | 'recipes-save'
  | 'add-food-scan'
  | 'add-food-several'
  | 'shopping-department'
  | 'shopping-hide-suggestion'
  | 'recipe-portions'
  | 'recipe-adjust'
  | 'recipe-adjust-amount'
  | 'profile-daily-goal'
  | 'profile-weight';

export const FEATURE_TIPS: Record<FeatureTipId, FeatureTipRules> = {
  'plan-copy-day': {},
  'plan-day-summary': { after: 'plan-copy-day' },
  'plan-move-meal': { after: 'plan-day-summary' },
  'recipes-share': { isCard: true },
  'recipes-save': {},
  'add-food-scan': {},
  'add-food-several': { after: 'add-food-scan' },
  'shopping-department': {},
  'shopping-hide-suggestion': { whileTyping: true },
  'recipe-portions': {},
  'recipe-adjust': {},
  'recipe-adjust-amount': { after: 'recipe-adjust', isNextStep: true },
  'profile-daily-goal': {},
  'profile-weight': { after: 'profile-daily-goal' },
};

export const IMPORT_SUGGESTION = 'import-suggestion';

export const tipTarget = (id: FeatureTipId | undefined) => ({ 'data-feature-tip': id });

export interface FeatureTips {
  openTip: FeatureTipId | null;
  isSeen: (id: string) => boolean;
  close: (id: FeatureTipId | typeof IMPORT_SUGGESTION) => void;
  reset: () => Promise<void>;
}

export const FeatureTipsContext = createContext<FeatureTips | null>(null);

export const useFeatureTips = () => useContext(FeatureTipsContext);
