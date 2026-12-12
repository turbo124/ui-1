import { describe, expect, it } from 'vitest';
import { Product } from '$app/common/interfaces/product';
import {
  customProposalItem,
  newProposalItem,
  proposalItemFromProduct,
  proposalItemIssues,
} from '$app/pages/proposals/common/proposal-item';

const product = {
  id: 'catalog-service',
  product_key: 'Website design',
  notes: 'Five pages\nResponsive design',
  price: 1800,
  cost: 600,
  tax_id: 'service-category',
  tax_name1: 'GST',
  tax_rate1: 10,
  tax_name2: '',
  tax_rate2: 0,
  tax_name3: '',
  tax_rate3: 0,
} as Product;

describe('standalone proposal items', () => {
  it('uses product selling price and preserves proposal identity, quantity and attachment', () => {
    const draft = {
      ...newProposalItem({ type: 'item', item_id: 'parent' }),
      quantity: 3,
    };
    const selected = proposalItemFromProduct(draft, product);
    expect(selected).toMatchObject({
      id: draft.id,
      product_id: product.id,
      product_key: product.product_key,
      title: product.product_key,
      notes: product.notes,
      unit_price: 1800,
      quantity: 3,
      optional_scope: { type: 'item', item_id: 'parent' },
      financial_defaults: {
        product_cost: 600,
        tax_id: 'service-category',
        tax_rate1: 10,
      },
    });
    expect(draft.product_id).toBeNull();
    expect(draft.title).toBe('');
  });

  it('retains a zero selling price rather than replacing it with internal cost', () => {
    const item = proposalItemFromProduct(newProposalItem(), {
      ...product,
      price: 0,
    });
    expect(item.unit_price).toBe(0);
    expect(proposalItemIssues(item, [])).toEqual({});
  });

  it('keeps tailored text, price and tax defaults when switching to a custom item', () => {
    const selected = proposalItemFromProduct(newProposalItem(), product);
    const tailored = {
      ...selected,
      title: 'Landing page design',
      notes: 'Client-specific scope',
      unit_price: 950,
    };
    expect(customProposalItem(tailored)).toEqual({
      ...tailored,
      product_id: null,
      product_key: null,
    });
    expect(product.notes).toBe('Five pages\nResponsive design');
    expect(product.price).toBe(1800);
  });

  it('attaches to a particular occurrence when the same product appears twice', () => {
    const first = proposalItemFromProduct(newProposalItem(), product);
    const second = proposalItemFromProduct(newProposalItem(), product);
    const optional = {
      ...newProposalItem({ type: 'item', item_id: first.id }),
      title: 'Training',
    };
    expect(first.id).not.toEqual(second.id);
    expect(first.product_id).toEqual(second.product_id);
    expect(proposalItemIssues(optional, [first, second])).toEqual({});
    expect(proposalItemIssues(optional, [second])).toEqual({
      optional_scope: true,
    });
    expect(
      proposalItemIssues(
        { ...optional, optional_scope: { type: 'item', item_id: product.id } },
        [first, second]
      )
    ).toEqual({ optional_scope: true });
  });

  it('allows proposal-wide optional items and refuses self, missing or optional parents', () => {
    const item = {
      ...newProposalItem({ type: 'proposal' }),
      title: 'Optional review',
    };
    expect(proposalItemIssues(item, [])).toEqual({});
    for (const item_id of [item.id, 'missing']) {
      expect(
        proposalItemIssues(
          { ...item, optional_scope: { type: 'item', item_id } },
          [item]
        )
      ).toEqual({ optional_scope: true });
    }
  });

  it('allows free-text items without notes and validates title, quantity and numeric price', () => {
    const item = { ...newProposalItem(), title: 'Consultation', notes: '' };
    expect(proposalItemIssues(item, [])).toEqual({});
    expect(
      proposalItemIssues(
        { ...item, title: '  ', quantity: 0, unit_price: NaN },
        []
      )
    ).toEqual({ title: true, quantity: true, unit_price: true });
  });
});
