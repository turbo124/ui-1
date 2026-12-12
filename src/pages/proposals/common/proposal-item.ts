import { v4 } from 'uuid';
import { Product } from '$app/common/interfaces/product';

export type ProposalOptionalScope =
  | { type: 'proposal' }
  | { type: 'item'; item_id: string };

export interface ProposalItem {
  id: string;
  comparison_key?: string;
  product_id: string | null;
  product_key: string | null;
  title: string;
  notes: string;
  quantity: number;
  unit_price: number;
  financial_defaults: Pick<
    Product,
    | 'tax_id'
    | 'tax_name1'
    | 'tax_rate1'
    | 'tax_name2'
    | 'tax_rate2'
    | 'tax_name3'
    | 'tax_rate3'
  > & { product_cost: number };
  optional_scope: ProposalOptionalScope | null;
}

export function newProposalItem(
  optional_scope: ProposalOptionalScope | null = null
): ProposalItem {
  return {
    id: v4(),
    product_id: null,
    product_key: null,
    title: '',
    notes: '',
    quantity: 1,
    unit_price: 0,
    financial_defaults: {
      tax_id: '',
      tax_name1: '',
      tax_rate1: 0,
      tax_name2: '',
      tax_rate2: 0,
      tax_name3: '',
      tax_rate3: 0,
      product_cost: 0,
    },
    optional_scope,
  };
}

export function proposalItemFromProduct(
  item: ProposalItem,
  product: Product
): ProposalItem {
  return {
    ...item,
    product_id: product.id,
    product_key: product.product_key,
    title: product.product_key,
    notes: product.notes || '',
    unit_price: product.price,
    financial_defaults: {
      tax_id: product.tax_id,
      tax_name1: product.tax_name1,
      tax_rate1: product.tax_rate1,
      tax_name2: product.tax_name2,
      tax_rate2: product.tax_rate2,
      tax_name3: product.tax_name3,
      tax_rate3: product.tax_rate3,
      product_cost: product.cost,
    },
  };
}

export function customProposalItem(item: ProposalItem): ProposalItem {
  return { ...item, product_id: null, product_key: null };
}

export function proposalItemIssues(
  item: ProposalItem,
  items: ProposalItem[]
): Partial<
  Record<'title' | 'quantity' | 'unit_price' | 'optional_scope', true>
> {
  const issues: ReturnType<typeof proposalItemIssues> = {};
  if (!item.title.trim()) issues.title = true;
  if (!Number.isFinite(item.quantity) || item.quantity <= 0)
    issues.quantity = true;
  if (!Number.isFinite(item.unit_price)) issues.unit_price = true;
  const scope = item.optional_scope;
  if (
    scope?.type === 'item' &&
    !items.some(
      (parent) =>
        parent.id === scope.item_id &&
        parent.id !== item.id &&
        parent.optional_scope === null
    )
  )
    issues.optional_scope = true;
  return issues;
}
