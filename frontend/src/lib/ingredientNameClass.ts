export const ingredientNameClass = (included: boolean) =>
  `font-semibold text-[15px] capitalize break-words leading-snug ${included ? 'text-on-surface' : 'text-on-surface-variant line-through'}`;
