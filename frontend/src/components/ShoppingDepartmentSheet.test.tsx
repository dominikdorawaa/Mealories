import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ShoppingDepartmentSheet } from './ShoppingDepartmentSheet';
import { t } from '../i18n';

const onPick = vi.fn();
const onCreate = vi.fn();
const onRename = vi.fn();
const onDelete = vi.fn();

beforeEach(() => {
  onPick.mockReset();
  onCreate.mockReset();
  onRename.mockReset();
  onDelete.mockReset();
  render(
    <ShoppingDepartmentSheet
      productName="Hummus"
      current="other"
      departments={[
        { id: 'dairy', label: 'Dairy', icon: 'egg', custom: false },
        { id: 'd1', label: 'Pet food', icon: 'label', custom: true },
        { id: 'other', label: 'Other', icon: 'category', custom: false },
      ]}
      onPick={onPick}
      onRename={onRename}
      onCreate={onCreate}
      onDelete={onDelete}
      onRemove={vi.fn()}
      onClose={vi.fn()}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: t('shopping.newDepartment') }));
});

afterEach(cleanup);

const field = () => screen.getByLabelText(t('shopping.newDepartmentName'));
const add = () => fireEvent.click(screen.getByRole('button', { name: t('shopping.newDepartmentAdd') }));

describe('ShoppingDepartmentSheet new department', () => {
  it('asks for a name that is not too long', () => {
    add();
    expect(screen.getByRole('alert').textContent).toBe(t('shopping.departmentNameRequired'));

    fireEvent.change(field(), { target: { value: 'x'.repeat(41) } });
    expect(screen.queryByRole('alert')).toBeNull();
    add();
    expect(screen.getByRole('alert').textContent).toBe(t('shopping.departmentNameTooLong'));
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('creates the department with the trimmed name', () => {
    expect(document.activeElement).toBe(field());
    fireEvent.change(field(), { target: { value: '  Pet food ' } });
    fireEvent.submit(field());

    expect(onCreate).toHaveBeenCalledWith('Pet food', 'Hummus');
  });
});

describe('ShoppingDepartmentSheet product name', () => {
  const nameField = () => screen.getByLabelText(t('shopping.name')) as HTMLInputElement;
  const save = () => screen.getByRole('button', { name: t('shopping.saveName') }) as HTMLButtonElement;

  it('offers saving only after the name changes', () => {
    expect(nameField().value).toBe('Hummus');
    expect(nameField().maxLength).toBe(255);
    expect(save().disabled).toBe(true);

    fireEvent.change(nameField(), { target: { value: ' Hummus ' } });
    expect(save().disabled).toBe(true);

    fireEvent.change(nameField(), { target: { value: ' Classic hummus ' } });
    fireEvent.click(save());

    expect(onRename).toHaveBeenCalledWith('Classic hummus');
  });

  it('rejects an empty name when saving and when picking or adding a department', () => {
    fireEvent.change(nameField(), { target: { value: '  ' } });
    fireEvent.click(save());
    expect(screen.getByRole('alert').textContent).toBe(t('shopping.nameRequired'));
    expect(nameField().getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(nameField());

    fireEvent.click(screen.getByRole('button', { name: 'Dairy' }));
    fireEvent.change(field(), { target: { value: 'Pet food' } });
    add();

    expect(onRename).not.toHaveBeenCalled();
    expect(onPick).not.toHaveBeenCalled();
    expect(onCreate).not.toHaveBeenCalled();

    fireEvent.change(nameField(), { target: { value: 'Tahini' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('passes the edited name along with the picked department', () => {
    fireEvent.change(nameField(), { target: { value: ' Tahini ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Dairy' }));

    expect(onPick).toHaveBeenCalledWith('dairy', 'Tahini');
  });
});

describe('ShoppingDepartmentSheet own departments', () => {
  it('lets only own departments be deleted', () => {
    expect(screen.queryByRole('button', { name: t('shopping.deleteDepartment', { name: 'Dairy' }) })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: t('shopping.deleteDepartment', { name: 'Pet food' }) }));

    expect(onDelete).toHaveBeenCalledWith('d1');
  });
});
