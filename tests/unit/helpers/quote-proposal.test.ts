import { describe, expect, it } from 'vitest';
import { InvoiceItemType } from '../../../src/common/interfaces/invoice-item';
import { Quote } from '../../../src/common/interfaces/quote';
import {
  chooseProposalOption,
  cloneProposalQuote,
  duplicateProposalOption,
  linkProposalItem,
  newProposal,
  newProposalGroup,
  newProposalOption,
  proposalDefaults,
  proposalPackageAmount,
  reconcileProposal,
  unlinkProposalItem,
  withProposalItemIds,
} from '../../../src/pages/quotes/common/proposal';

function offer(): Quote {
  const proposal = newProposal('comparison');
  const group = newProposalGroup('Packages');
  const a = { ...newProposalOption('Essential'), item_ids: ['a1', 'a2'] };
  const b = { ...newProposalOption('Growth'), item_ids: ['b'] };
  group.options = [a, b];
  group.default_option_ids = [a.id];
  proposal.groups = [group];
  return {
    proposal,
    line_items: ['base', 'a1', 'a2', 'b', 'extra'].map((id, index) => ({
      quote_item_id: id,
      _id: id,
      cost: 10,
      quantity: 1,
      is_optional: index > 0,
      type_id: InvoiceItemType.Product,
    })),
  } as Quote;
}

describe('quote proposal scope editing', () => {
  it('moves an ordinary required quote item into a package only through an explicit move', () => {
    const quote = offer();
    const group = quote.proposal!.groups[0];
    const option = group.options[0];
    expect(linkProposalItem(quote, group.id, option.id, 'base')).toBe(quote);
    const linked = linkProposalItem(quote, group.id, option.id, 'base', true);
    expect(linked.proposal!.groups[0].options[0].item_ids).toEqual([
      'a1',
      'a2',
      'base',
    ]);
    expect(linked.line_items[0]).toEqual({
      ...quote.line_items[0],
      is_optional: true,
    });
    expect(quote.line_items[0].is_optional).toBe(false);
    expect(quote.proposal!.groups[0].options[0].item_ids).toEqual(['a1', 'a2']);
    expect(linked.line_items).toHaveLength(quote.line_items.length);
  });
  it('links optional additions without copying prices and unlinks them without deleting the source line', () => {
    const quote = offer();
    const group = quote.proposal!.groups[0];
    const option = group.options[0];
    const linked = linkProposalItem(quote, group.id, option.id, 'extra');
    const original = quote.line_items[4];
    expect(linked.proposal!.groups[0].options[0].item_ids).toContain('extra');
    expect(linked.line_items[4]).toEqual(original);
    const unlinked = unlinkProposalItem(linked, group.id, option.id, 'extra');
    expect(unlinked.proposal!.groups[0].options[0].item_ids).not.toContain(
      'extra'
    );
    expect(unlinked.line_items).toEqual(linked.line_items);
    expect(unlinked.line_items[4]).toEqual(original);
  });
  it('preserves package ownership and rejects missing source items or package targets', () => {
    const quote = offer();
    const group = quote.proposal!.groups[0];
    expect(linkProposalItem(quote, group.id, group.options[1].id, 'a1')).toBe(
      quote
    );
    expect(linkProposalItem(quote, group.id, group.options[0].id, 'a1')).toBe(
      quote
    );
    expect(linkProposalItem(quote, group.id, 'missing', 'extra')).toBe(quote);
    expect(
      linkProposalItem(quote, group.id, group.options[0].id, 'missing')
    ).toBe(quote);
  });
  it('sums server-priced package components and leaves unconfigured prices unset', () => {
    const pricing = {
      includes_tax: false,
      items: {
        a: { amount: 40, formatted: '$40.00', unit_price: '$40.00' },
        b: { amount: 20, formatted: '$20.00', unit_price: '$20.00' },
        free: { amount: 0, formatted: '$0.00', unit_price: '$0.00' },
      },
    };
    expect(proposalPackageAmount(['a', 'b'], pricing)).toBe(60);
    expect(proposalPackageAmount(['free'], pricing)).toBe(0);
    expect(proposalPackageAmount([], pricing)).toBeUndefined();
    expect(proposalPackageAmount(['a', 'missing'], pricing)).toBeUndefined();
    expect(proposalPackageAmount(['a'], undefined)).toBeUndefined();
  });
  it('keeps persistent IDs and does not mutate financial rows', () => {
    const quote = offer();
    const ids = withProposalItemIds(quote.line_items);
    expect(ids.map((item) => item.quote_item_id)).toEqual([
      'base',
      'a1',
      'a2',
      'b',
      'extra',
    ]);
    expect(ids[0]).not.toBe(quote.line_items[0]);
  });
  it('switches complete exclusive packages while preserving extras', () => {
    const quote = offer();
    expect(proposalDefaults(quote)).toEqual([1, 2]);
    expect(
      chooseProposalOption(
        quote,
        [1, 2, 4],
        quote.proposal!.groups[0].options[1].id
      )
    ).toEqual([4, 3]);
  });
  it('keeps membership after row reordering', () => {
    const quote = offer();
    quote.line_items.reverse();
    expect(proposalDefaults(quote)).toEqual([2, 3]);
  });
  it('unassigns deleted or newly required rows without deleting packages', () => {
    const quote = offer();
    quote.line_items = quote.line_items.filter(
      (item) => item.quote_item_id !== 'a1'
    );
    quote.line_items.find((item) => item.quote_item_id === 'a2')!.is_optional =
      false;
    const proposal = reconcileProposal(quote.proposal!, quote.line_items);
    expect(proposal.groups[0].options[0].item_ids).toEqual([]);
    expect(proposal.groups[0].options).toHaveLength(2);
    expect(quote.proposal!.groups[0].options[0].item_ids).toEqual(['a1', 'a2']);
  });
  it('duplicates package rows with independent identities', () => {
    const quote = offer();
    const group = quote.proposal!.groups[0];
    const copy = duplicateProposalOption(quote, group.id, group.options[0].id);
    expect(quote.line_items).toHaveLength(5);
    expect(copy.line_items).toHaveLength(7);
    const added = copy.proposal!.groups[0].options[2];
    expect(added.id).not.toEqual(group.options[0].id);
    expect(
      added.item_ids.every((id) =>
        copy.line_items.some((item) => item.quote_item_id === id)
      )
    ).toBe(true);
    expect(added.item_ids.some((id) => ['a1', 'a2'].includes(id))).toBe(false);
  });
  it('restores an accepted offer when cloning and clears signing state', () => {
    const quote = offer();
    quote.proposal_offer = {
      line_items: quote.line_items,
      partial: 50,
      selected_options: [3],
    };
    quote.line_items = [quote.line_items[0], quote.line_items[3]];
    const copy = cloneProposalQuote(quote);
    expect(copy.line_items).toHaveLength(5);
    expect(copy.partial).toEqual(50);
    expect(copy.proposal_offer).toBeUndefined();
    expect(copy.sync).toBeUndefined();
    expect(
      copy.proposal!.groups[0].options[0].item_ids.every((id) =>
        copy.line_items.some((item) => item.quote_item_id === id)
      )
    ).toBe(true);
    expect(proposalDefaults(copy)).toEqual([1, 2]);
  });
});
