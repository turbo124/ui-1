import { cloneDeep } from 'lodash';
import { v4 } from 'uuid';
import { InvoiceItem } from '$app/common/interfaces/invoice-item';
import { Quote } from '$app/common/interfaces/quote';
import {
  ProposalGroup,
  ProposalOption,
  ProposalPricing,
  QuoteProposal,
} from '$app/common/interfaces/quote-proposal';

export function proposalPackageAmount(
  ids: string[],
  pricing: ProposalPricing | undefined
): number | undefined {
  if (!ids.length || !pricing || ids.some((id) => !pricing.items[id]))
    return undefined;
  return ids.reduce((total, id) => total + pricing.items[id].amount, 0);
}

export function withProposalItemIds(items: InvoiceItem[]): InvoiceItem[] {
  return items.map((item) => ({
    ...item,
    quote_item_id: item.quote_item_id || v4(),
  }));
}

export function linkProposalItem(
  quote: Quote,
  groupId: string,
  optionId: string,
  itemId: string,
  moveRequired = false
): Quote {
  const group = quote.proposal?.groups.find((value) => value.id === groupId);
  const option = group?.options.find((value) => value.id === optionId);
  const item = quote.line_items.find((value) => value.quote_item_id === itemId);
  if (!option || !item || (!item.is_optional && !moveRequired)) return quote;
  const owned = quote.proposal!.groups.some((value) =>
    value.options.some((candidate) => candidate.item_ids.includes(itemId))
  );
  if (owned) return quote;

  return {
    ...quote,
    line_items: quote.line_items.map((value) =>
      value.quote_item_id === itemId ? { ...value, is_optional: true } : value
    ),
    proposal: {
      ...quote.proposal!,
      groups: quote.proposal!.groups.map((value) =>
        value.id !== groupId
          ? value
          : {
              ...value,
              options: value.options.map((candidate) =>
                candidate.id === optionId
                  ? { ...candidate, item_ids: [...candidate.item_ids, itemId] }
                  : candidate
              ),
            }
      ),
    },
  };
}

export function unlinkProposalItem(
  quote: Quote,
  groupId: string,
  optionId: string,
  itemId: string
): Quote {
  if (!quote.proposal) return quote;
  return {
    ...quote,
    proposal: {
      ...quote.proposal,
      groups: quote.proposal.groups.map((group) =>
        group.id !== groupId
          ? group
          : {
              ...group,
              options: group.options.map((option) =>
                option.id !== optionId
                  ? option
                  : {
                      ...option,
                      item_ids: option.item_ids.filter((id) => id !== itemId),
                    }
              ),
            }
      ),
    },
  };
}

export function newProposal(layout: QuoteProposal['layout']): QuoteProposal {
  return { schema_version: 1, layout, title: '', introduction: '', groups: [] };
}

export function newProposalOption(title: string): ProposalOption {
  return { id: v4(), title, description: '', item_ids: [], features: {} };
}

export function newProposalGroup(title: string): ProposalGroup {
  return {
    id: v4(),
    title,
    description: '',
    selection: 'single',
    required: true,
    max_selections: null,
    default_option_ids: [],
    recommended_option_id: null,
    presentation: 'comparison',
    features: [],
    options: [],
  };
}

export function reconcileProposal(
  proposal: QuoteProposal,
  items: InvoiceItem[]
): QuoteProposal {
  const eligible = new Set(
    items.filter((item) => item.is_optional).map((item) => item.quote_item_id)
  );
  return {
    ...proposal,
    groups: proposal.groups.map((group) => ({
      ...group,
      options: group.options.map((option) => ({
        ...option,
        item_ids: option.item_ids.filter((id) => eligible.has(id)),
      })),
    })),
  };
}

export function proposalDefaults(quote: Quote): number[] {
  const ids = new Set(
    quote.proposal?.groups.flatMap((group) =>
      group.options
        .filter((option) => group.default_option_ids.includes(option.id))
        .flatMap((option) => option.item_ids)
    ) || []
  );
  return quote.line_items.flatMap((item, index) =>
    item.quote_item_id && ids.has(item.quote_item_id) ? [index] : []
  );
}

export function chooseProposalOption(
  quote: Quote,
  selected: number[],
  id: string
): number[] {
  for (const group of quote.proposal?.groups || []) {
    const option = group.options.find((option) => option.id === id);
    if (!option) continue;
    const indexes = quote.line_items.flatMap((item, index) =>
      option.item_ids.includes(item.quote_item_id || '') ? [index] : []
    );
    if (indexes.every((index) => selected.includes(index)))
      return selected.filter((index) => !indexes.includes(index));
    const allIds = new Set(group.options.flatMap((option) => option.item_ids));
    const remaining =
      group.selection === 'single'
        ? selected.filter(
            (index) => !allIds.has(quote.line_items[index]?.quote_item_id || '')
          )
        : selected;
    return [...new Set([...remaining, ...indexes])];
  }
  return selected;
}

export function duplicateProposalOption(
  quote: Quote,
  groupId: string,
  optionId: string
): Quote {
  const result = cloneDeep(quote);
  const group = result.proposal?.groups.find((group) => group.id === groupId);
  const source = group?.options.find((option) => option.id === optionId);
  if (!group || !source) return result;
  const rows = result.line_items
    .filter((item) => source.item_ids.includes(item.quote_item_id || ''))
    .map((item) => ({ ...item, _id: v4(), quote_item_id: v4() }));
  result.line_items.push(...rows);
  group.options.push({
    ...cloneDeep(source),
    id: v4(),
    title: `${source.title} (copy)`,
    item_ids: rows.map((item) => item.quote_item_id),
  });
  return result;
}

export function cloneProposalQuote(quote: Quote): Quote {
  const result = cloneDeep(quote);
  if (result.proposal_offer) {
    result.line_items = result.proposal_offer.line_items;
    result.partial = result.proposal_offer.partial;
  }
  result.proposal_offer = undefined;
  const mapping = new Map<string, string>();
  result.line_items = result.line_items.map((item) => {
    const id = v4();
    if (item.quote_item_id) mapping.set(item.quote_item_id, id);
    return { ...item, _id: v4(), quote_item_id: id };
  });
  result.sync = undefined;
  if (result.proposal)
    result.proposal.groups.forEach((group) =>
      group.options.forEach((option) => {
        option.item_ids = option.item_ids.map((id) => mapping.get(id) || id);
      })
    );
  return result;
}
