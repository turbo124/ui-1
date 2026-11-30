import { entities, type Role, userId } from './contract';

export { entities, type Role, userId } from './contract';
export const params = new URLSearchParams(location.search);
export const role = (params.get('role') || 'none') as Role;
export const ownership = {
  user_id: role === 'creator' ? userId : 'another-user',
  assigned_user_id: role === 'assignee' ? userId : '',
};
export const permissions =
  role === 'view'
    ? entities.map((entity) => `view_${entity}`)
    : role === 'edit'
      ? entities.map((entity) => `edit_${entity}`)
      : role === 'view_all' || role === 'edit_all'
        ? [role]
        : role === 'create'
          ? ['create_invoice', 'create_expense']
          : [];
export function resource(entity: string) {
  return {
    ...ownership,
    id: `${entity}-target`,
    number: `${entity.toUpperCase()}-001`,
    name: `${entity} record`,
    display_name: `${entity} record`,
    country_id: '840',
    currency_id: '1',
    amount: 100,
    balance: 100,
    paid_to_date: 0,
    refunded: 0,
    credit_balance: 0,
    is_deleted: false,
    archived_at: 0,
    created_at: 1700000000,
    updated_at: 1700000000,
    date: '2026-06-09',
    due_date: '2026-06-30',
    contacts: [],
    documents: [],
    tags: [],
    settings: { currency_id: '1', payment_terms: '30' },
    group_settings: { id: 'group-target', name: 'Group', settings: {} },
    group_settings_id: 'group-target',
    custom_value1: '',
    custom_value2: '',
    custom_value3: '',
    custom_value4: '',
    line_items: [],
    time_log: '[]',
    task_rate: 100,
    budgeted_hours: 0,
    vat_number: '',
    id_number: '',
    phone: '',
    website: '',
    routing_id: '',
    public_notes: '',
    private_notes: '',
    is_tax_exempt: false,
    client_id: 'client-target',
    vendor_id: 'vendor-target',
    project_id: 'project-target',
    invoice_id: '',
    expense_id: '',
    transaction_id: '',
    recurring_id: '',
    status_id: '2',
    activities: [],
    invitations: [],
    paymentables: [],
    payments: [],
    company_id: 'cta-company',
    tax_info: {},
    gateway_tokens: [],
  };
}
