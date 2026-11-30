import { Fragment, type ReactNode } from 'react';
import { PaymentTermsTooltip } from '$app/components/PaymentTermsTooltip';
import { useClientColumns } from '$app/pages/clients/common/hooks/useClientColumns';
import { useDocumentColumns } from '$app/pages/clients/show/hooks/useDocumentColumns';
import { useGenerateActivityElement as useCreditActivity } from '$app/pages/credits/edit/components/Activities';
import { useGenerateActivityElement as useDashboardActivity } from '$app/pages/dashboard/hooks/useGenerateActivityElement';
import { useExpenseColumns } from '$app/pages/expenses/common/hooks';
import { useGenerateActivityElement as useInvoiceActivity } from '$app/pages/invoices/common/components/InvoiceSlider';
import { useInvoiceColumns } from '$app/pages/invoices/common/hooks/useInvoiceColumns';
import { useGenerateActivityElement as usePaymentActivity } from '$app/pages/payments/common/hooks/useGenerateActivityElement';
import { usePurchaseOrderColumns } from '$app/pages/purchase-orders/common/hooks';
import { useGenerateActivityElement as usePurchaseOrderActivity } from '$app/pages/purchase-orders/edit/components/Activities';
import { useGenerateActivityElement as useQuoteActivity } from '$app/pages/quotes/common/components/QuoteSlider';
import { useGenerateActivityElement as useRecurringInvoiceActivity } from '$app/pages/recurring-invoices/common/components/RecurringInvoiceSlider';
import { usePreview } from '$app/pages/reports/common/components/Preview';
import { useTaskActivity } from './private-components';
import { useTaskColumns } from '$app/pages/tasks/common/hooks';
import { useTransactionColumns } from '$app/pages/transactions/common/hooks/useTransactionColumns';
import { resource } from './model';

const section = (id: string, children: ReactNode) => (
  <section key={id} data-testid={id}>
    {children}
  </section>
);
export function Columns() {
  const task = useTaskColumns();
  const invoice = useInvoiceColumns();
  const expense = useExpenseColumns();
  const purchase = usePurchaseOrderColumns();
  const transaction = useTransactionColumns();
  const client = useClientColumns();
  const document = useDocumentColumns();
  const source = {
    ...resource('source'),
    invoice_id: 'invoice-target',
    recurring_id: 'recurring_invoice-target',
    transaction_id: 'bank_transaction-target',
    project: resource('project'),
    vendor: {
      ...resource('vendor'),
      contacts: [{ first_name: 'Vendor', last_name: 'Contact' }],
    },
    expense: resource('expense'),
    group_settings: { name: 'Group' },
  };
  const format = (columns: typeof task, column: string, value: unknown = '') =>
    columns
      .find((c) => c.column === column)
      ?.format?.(value as never, source as never) as ReactNode;
  return (
    <>
      {[
        section('task-invoice', format(task, 'status')),
        section(
          'invoice-recurring',
          format(invoice as never, 'recurring_invoice')
        ),
        section(
          'expense-transaction',
          format(expense as never, 'transaction', 'bank_transaction-target')
        ),
        section('invoice-project', format(invoice as never, 'project')),
        section('expense-project', format(expense as never, 'project')),
        section('po-vendor', format(purchase as never, 'vendor')),
        section('po-expense', format(purchase as never, 'expense')),
        section('po-contact', format(purchase as never, 'contact_name')),
        section(
          'transaction-invoice',
          format(transaction as never, 'invoices', 'invoice-target')
        ),
        section(
          'transaction-expense',
          format(transaction as never, 'expense', 'expense-target')
        ),
        section(
          'client-group',
          format(client as never, 'group', 'group-target')
        ),
        section(
          'document-invoice',
          format(
            document as never,
            'linked_to',
            '/invoices/invoice-target/edit'
          )
        ),
      ]}
    </>
  );
}
const activity = {
  id: 'activity-target',
  activity_type_id: 9000,
  created_at: 1700000000,
  user: { label: 'Person' },
  notes: 'Activity note',
  ip: '',
  ...Object.fromEntries(
    [
      'client',
      'invoice',
      'payment',
      'credit',
      'quote',
      'task',
      'recurring_invoice',
      'recurring_expense',
      'purchase_order',
      'expense',
      'vendor',
      'subscription',
    ].map((entity) => [
      entity,
      { hashed_id: `${entity}-target`, label: `${entity}-label` },
    ])
  ),
  contact: {
    hashed_id: 'client-target',
    label: 'contact-label',
    contact_entity: 'clients',
  },
};
export function Activities() {
  const generators = [
    useDashboardActivity(),
    useInvoiceActivity(),
    useCreditActivity(),
    usePurchaseOrderActivity(),
    usePaymentActivity(),
    useQuoteActivity(),
    useRecurringInvoiceActivity(),
    useTaskActivity(),
  ];
  return (
    <>
      {generators.map((generate, index) =>
        section(
          `activity-${index}`,
          <Fragment>{generate(activity as never)}</Fragment>
        )
      )}
    </>
  );
}
export function Report() {
  const preview = usePreview();
  return (
    <div data-testid="report-credit">
      {preview?.rows[0]?.[0]?.display_value}
    </div>
  );
}
export function PaymentTerms() {
  return (
    <div data-testid="terms">
      <PaymentTermsTooltip client={resource('client') as never} />
    </div>
  );
}
