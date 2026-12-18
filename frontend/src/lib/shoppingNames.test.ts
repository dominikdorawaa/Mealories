import { describe, expect, it } from 'vitest';
import { shoppingSuggestions, splitShoppingNames } from './shoppingNames';

describe('splitShoppingNames', () => {
  it.each([
    ['apples, milk,bread', ['apples', 'milk', 'bread']],
    ['  brown   rice ', ['brown rice']],
    [' , milk,, ', ['milk']],
    ['milk 3,2%, bread', ['milk 3,2%', 'bread']],
    ['1,5 kg potatoes', ['1,5 kg potatoes']],
    ['cola 2, 3 eggs', ['cola 2', '3 eggs']],
    ['', []],
  ])('splits %j', (text, names) => {
    expect(splitShoppingNames(text)).toEqual(names);
  });
});

describe('shoppingSuggestions', () => {
  const history = [
    { name: 'Milk', times_added: 9 },
    { name: 'Bread', times_added: 4 },
    { name: 'Sour milk', times_added: 2 },
    { name: 'Mlik', times_added: 1 },
  ];
  const products = ['Almond milk', 'milk', 'Muesli'];
  const suggest = (text: string, listed: string[] = []) => shoppingSuggestions({ text, history, products, listed });

  it('offers only names added at least twice before anything is typed', () => {
    expect(suggest('').map(suggestion => suggestion.name)).toEqual(['Milk', 'Bread', 'Sour milk']);
  });

  it('skips names that are on the list or already typed', () => {
    expect(suggest('', ['milk']).map(suggestion => suggestion.name)).toEqual(['Bread', 'Sour milk']);
    expect(suggest('bread, ').map(suggestion => suggestion.name)).toEqual(['Milk', 'Sour milk']);
  });

  it('matches the beginning of any word in the last name, history before products', () => {
    expect(suggest('bread, MI')).toEqual([
      { name: 'Milk', fromHistory: true },
      { name: 'Sour milk', fromHistory: true },
      { name: 'Almond milk', fromHistory: false },
    ]);
    expect(suggest('sour m').map(suggestion => suggestion.name)).toEqual(['Sour milk']);
    expect(suggest('ilk')).toEqual([]);
  });

  it('does not offer hidden names, also when a product has the same name', () => {
    const hidden = [{ name: 'MILK', times_added: 0 }, { name: 'muesli', times_added: 0 }];
    expect(shoppingSuggestions({ text: 'm', history: hidden, products, listed: [] }).map(suggestion => suggestion.name)).toEqual(['Almond milk']);
    expect(shoppingSuggestions({ text: '', history: hidden, products, listed: [] })).toEqual([]);
  });

  it('offers at most four names', () => {
    expect(suggest('m').map(suggestion => suggestion.name)).toEqual(['Milk', 'Sour milk', 'Mlik', 'Almond milk']);
  });
});
