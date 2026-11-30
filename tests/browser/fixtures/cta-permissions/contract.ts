export const entities = [
  'client',
  'product',
  'invoice',
  'payment',
  'recurring_invoice',
  'quote',
  'credit',
  'project',
  'task',
  'vendor',
  'expense',
  'recurring_expense',
  'bank_transaction',
  'purchase_order',
] as const;
export type Entity = (typeof entities)[number];
export const roles = [
  'admin',
  'owner',
  'view',
  'edit',
  'view_all',
  'edit_all',
  'creator',
  'assignee',
  'none',
] as const;
export type Role = (typeof roles)[number] | 'create';
export const userId = 'cta-user';
