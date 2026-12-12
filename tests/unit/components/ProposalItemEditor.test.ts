import { createElement, useState } from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Product } from '$app/common/interfaces/product';
import { ProductSelector } from '$app/components/products/ProductSelector';
import {
  newProposalItem,
  ProposalItem,
  proposalItemFromProduct,
} from '$app/pages/proposals/common/proposal-item';
import { ProposalItemEditor } from '$app/pages/proposals/components/ProposalItemEditor';

vi.mock('react-i18next', () => ({
  useTranslation: () => [
    (key: string, options?: { defaultValue?: string }) =>
      options?.defaultValue ?? key,
  ],
}));
vi.mock('$app/components/products/ProductSelector', () => ({
  ProductSelector: (props: object) => createElement('product-picker', props),
}));
vi.mock('$app/components/forms', () => ({
  InputField: (props: object) => createElement('input', props),
  SelectField: (props: { children?: React.ReactNode }) =>
    createElement('select', props, props.children),
  Button: (props: { children?: React.ReactNode }) =>
    createElement('button', props, props.children),
}));

const product = {
  id: 'catalog-design',
  product_key: 'Design',
  notes: 'Catalog notes',
  price: 900,
  cost: 300,
  tax_id: '',
  tax_name1: '',
  tax_rate1: 0,
  tax_name2: '',
  tax_rate2: 0,
  tax_name3: '',
  tax_rate3: 0,
} as Product;
let renderer: ReactTestRenderer;
afterEach(() => {
  if (renderer) act(() => renderer.unmount());
});

function open(
  initial = newProposalItem(),
  items: ProposalItem[] = [],
  readOnly = false
) {
  const save = vi.fn();
  function Editor() {
    const [value, onChange] = useState(initial);
    return createElement(ProposalItemEditor, {
      value,
      onChange,
      items,
      onSave: save,
      readOnly,
    });
  }
  act(() => {
    renderer = create(createElement(Editor));
  });
  const field = (name: string) =>
    renderer.root
      .findAllByType('input')
      .find((input) => input.props.id.endsWith(`-${name}`))!;
  const value = () =>
    renderer.root.findByType(ProposalItemEditor).props.value as ProposalItem;
  const submit = () =>
    act(() =>
      renderer.root
        .findByType('form')
        .props.onSubmit({ preventDefault: vi.fn() })
    );
  return { save, field, value, submit };
}

describe('proposal item editor', () => {
  it('always offers the native product selector and keeps title and notes editable after selection', () => {
    const editor = open();
    expect(renderer.root.findByType(ProductSelector).props.nullable).toBe(
      false
    );
    act(() =>
      renderer.root
        .findByType(ProductSelector)
        .props.onChange({ resource: product, label: product.product_key })
    );
    expect(editor.field('title').props.value).toBe('Design');
    expect(editor.field('notes').props.value).toBe('Catalog notes');
    expect(editor.field('price').props.value).toBe(900);
    act(() => editor.field('title').props.onValueChange('A tailored design'));
    act(() => editor.field('notes').props.onValueChange('Tailored notes'));
    expect(renderer.root.findByType(ProductSelector).props.defaultValue).toBe(
      product.product_key
    );
    act(() =>
      renderer.root
        .findByType(ProductSelector)
        .props.onChange({ resource: null, label: product.product_key })
    );
    editor.submit();
    expect(editor.save).toHaveBeenCalledWith(
      expect.objectContaining({
        product_id: product.id,
        title: 'A tailored design',
        notes: 'Tailored notes',
        unit_price: 900,
      })
    );
    expect(product.notes).toBe('Catalog notes');
  });

  it('saves custom text without creating or requiring a catalog product', () => {
    const editor = open();
    act(() =>
      editor.field('title').props.onValueChange('  Custom consultation  ')
    );
    act(() =>
      editor.field('notes').props.onValueChange('Scope agreed with the client')
    );
    editor.submit();
    expect(editor.save).toHaveBeenCalledWith(
      expect.objectContaining({
        product_id: null,
        title: 'Custom consultation',
        notes: 'Scope agreed with the client',
      })
    );
    expect(renderer.root.findAllByType(ProductSelector)).toHaveLength(1);
  });

  it('clears the product association without erasing tailored text or pricing', () => {
    const item = {
      ...proposalItemFromProduct(newProposalItem(), product),
      title: 'Tailored design',
      unit_price: 725,
    };
    const editor = open(item);
    act(() =>
      renderer.root.findByType(ProductSelector).props.onClearButtonClick()
    );
    expect(editor.value()).toMatchObject({
      product_id: null,
      title: 'Tailored design',
      notes: 'Catalog notes',
      unit_price: 725,
    });
  });

  it('uses a proposal item id for optional scope and offers the whole proposal as an alternative', () => {
    const parent = proposalItemFromProduct(newProposalItem(), product);
    const other = proposalItemFromProduct(newProposalItem(), product);
    const addon = {
      ...newProposalItem({ type: 'item', item_id: parent.id }),
      title: 'Optional training',
    };
    const editor = open(addon, [parent, other]);
    const scope = () => renderer.root.findByType('select');
    expect(scope().props.value).toBe(`item:${parent.id}`);
    expect(
      renderer.root.findAllByType('option').map((option) => option.props.value)
    ).toEqual(['proposal', `item:${parent.id}`, `item:${other.id}`]);
    act(() => scope().props.onValueChange('proposal'));
    editor.submit();
    expect(editor.save).toHaveBeenLastCalledWith(
      expect.objectContaining({ optional_scope: { type: 'proposal' } })
    );
    act(() => scope().props.onValueChange(`item:${other.id}`));
    editor.submit();
    expect(editor.save).toHaveBeenLastCalledWith(
      expect.objectContaining({
        optional_scope: { type: 'item', item_id: other.id },
      })
    );
  });

  it('refuses invalid data and ignores edits and submit in a read-only editor', () => {
    const invalid = open();
    invalid.submit();
    expect(invalid.save).not.toHaveBeenCalled();
    act(() => renderer.unmount());
    const initial = proposalItemFromProduct(newProposalItem(), product);
    const readonly = open(initial, [], true);
    act(() =>
      renderer.root
        .findByType(ProductSelector)
        .props.onChange({ resource: product })
    );
    act(() => readonly.field('title').props.onValueChange('Changed'));
    readonly.submit();
    expect(readonly.value()).toEqual(initial);
    expect(readonly.save).not.toHaveBeenCalled();
  });
});
