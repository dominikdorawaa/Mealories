import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SOURCES = Object.fromEntries(
  ts.sys.readDirectory('src', ['.tsx'], ['**/*.test.tsx']).map(path => [path, ts.sys.readFile(path) ?? '']),
);

const TYPES_WITHOUT_KEYBOARD = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit']);

const SHARED_FIELD = 'src/components/TextField.tsx';
const SIGN_IN_FIELDS = 'src/components/auth/AuthControls.tsx';
const ALLOWED = [SHARED_FIELD, SIGN_IN_FIELDS];

function rawTextInputs(path: string, source: string): string[] {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText(file) === 'input') {
      const type = node.attributes.properties.find(property => ts.isJsxAttribute(property) && property.name.getText(file) === 'type');
      const value = type && ts.isJsxAttribute(type) && type.initializer && ts.isStringLiteral(type.initializer) ? type.initializer.text : 'text';
      if (!TYPES_WITHOUT_KEYBOARD.has(value)) found.push(`${path}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

describe('text field usage', () => {
  it('finds raw text inputs and skips controls without a keyboard', () => {
    const source = '<><input /><input {...field} /><input type="number" /><input type={kind} /><input type="checkbox" /><textarea /></>';
    expect(rawTextInputs('sample.tsx', source)).toHaveLength(4);
  });

  it('uses TextField or NumberField for every field outside sign-in', () => {
    const offenders = Object.entries(SOURCES)
      .filter(([path]) => !ALLOWED.includes(path))
      .flatMap(([path, source]) => rawTextInputs(path, source));
    expect(offenders).toEqual([]);
  });

  it('keeps no exception that is no longer needed', () => {
    const unused = ALLOWED.filter(path => rawTextInputs(path, SOURCES[path] ?? '').length === 0);
    expect(unused).toEqual([]);
  });

  it('keeps the sign-in fields where a password or a code is entered', () => {
    const users = Object.entries(SOURCES).filter(([, source]) => source.includes('/AuthControls')).map(([path]) => path);
    expect(users.sort()).toEqual([
      'src/components/settings/EmailChangePage.tsx',
      'src/components/settings/EmailCodeForm.tsx',
      'src/components/settings/IdentityPage.tsx',
      'src/components/settings/PasswordChangePage.tsx',
      'src/pages/Login.tsx',
    ]);
  });
});
