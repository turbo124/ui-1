import { getDefaultStore, type PrimitiveAtom } from 'jotai';
import type { ComponentProps } from 'react';
import { Outlet, Route, Routes } from 'react-router-dom';
import { Gateways } from '$app/pages/clients/show/components/Gateways';
import {
  ExpenseSlider,
  expenseSliderAtom,
  expenseSliderVisibilityAtom,
} from '$app/pages/expenses/common/components/ExpenseSlider';
import { Details as ExpenseDetails } from '$app/pages/expenses/create/components/Details';
import {
  InvoiceSlider,
  invoiceSliderAtom,
  invoiceSliderVisibilityAtom,
} from '$app/pages/invoices/common/components/InvoiceSlider';
import InvoiceEdit from '$app/pages/invoices/edit/Edit';
import {
  ProjectSlider,
  projectSliderAtom,
  projectSliderVisibilityAtom,
} from '$app/pages/projects/common/components/ProjectSlider';
import ProjectShow from '$app/pages/projects/show/Show';
import { useActions as usePurchaseActions } from '$app/pages/purchase-orders/common/hooks';
import { useCustomBulkActions as usePurchaseBulk } from '$app/pages/purchase-orders/common/hooks/useCustomBulkActions';
import {
  RecurringExpenseSlider,
  recurringExpenseSliderAtom,
  recurringExpenseSliderVisibilityAtom,
} from '$app/pages/recurring-expenses/common/components/RecurringExpenseSlider';
import { Details as RecurringExpenseDetails } from '$app/pages/recurring-expenses/components/Details';
import { TaskDetails } from '$app/pages/tasks/common/components/TaskDetails';
import {
  TaskSlider,
  taskSliderAtom,
  taskSliderVisibilityAtom,
} from '$app/pages/tasks/common/components/TaskSlider';
import { useActions as useTransactionActions } from '$app/pages/transactions/common/hooks/useActions';
import { Details as TransactionDetails } from '$app/pages/transactions/components/Details';
import Transactions from '$app/pages/transactions/index/Transactions';
import invoiceFixture from '$tests/helpers/data/invoice';
import { params, resource, userId } from './model';

const noop = () => {};
export function sourceFor(entity: string) {
  return {
    ...invoiceFixture,
    ...resource(entity),
    id: `${entity}-source`,
    user_id: userId,
    expense: resource('expense'),
    client: resource('client'),
    vendor: resource('vendor'),
    project: resource('project'),
    invoice_id: entity === 'task' ? 'invoice-target' : '',
    recurring_id: 'recurring_invoice-target',
    frequency_id: '5',
    transaction_id: 'bank_transaction-target',
    category_id: '',
    tasks: [resource('task')],
    invoices: [resource('invoice')],
    quotes: [resource('quote')],
    expenses: [resource('expense')],
    line_items:
      entity === 'invoice'
        ? [
            {
              ...invoiceFixture.line_items[0],
              task_id: 'task-target',
              expense_id: 'expense-target',
              tax_rate1: 0,
              tax_rate2: 0,
              tax_rate3: 0,
            },
          ]
        : [],
    payment_id: 'payment-target',
    bank_integration_id: 'bank-target',
    base_type: params.get('debit') ? 'DEBIT' : 'CREDIT',
    type: 'deposit',
    status_id: '3',
    invoice_ids: ['invoice-target'],
    expense_id: entity === 'purchase_order' ? '' : 'expense-target',
    ninja_category_id: 'category-target',
    tax_amount1: 0,
    tax_amount2: 0,
    tax_amount3: 0,
    foreign_amount: 0,
    sync: {},
    backup: {},
    location_id: '',
    vat_number: '',
    id_number: '',
  };
}
const sliders = {
  'invoice-slider': [invoiceSliderAtom, invoiceSliderVisibilityAtom, 'invoice'],
  'expense-slider': [expenseSliderAtom, expenseSliderVisibilityAtom, 'expense'],
  'recurring-expense-slider': [
    recurringExpenseSliderAtom,
    recurringExpenseSliderVisibilityAtom,
    'recurring_expense',
  ],
  'project-slider': [projectSliderAtom, projectSliderVisibilityAtom, 'project'],
  'task-slider': [taskSliderAtom, taskSliderVisibilityAtom, 'task'],
} as const;
// Initialize fixture state once, before React mounts the production components.
const selectedSlider = sliders[params.get('surface') as keyof typeof sliders];
if (selectedSlider) {
  getDefaultStore().set(
    selectedSlider[0] as PrimitiveAtom<unknown>,
    sourceFor(selectedSlider[2]) as never
  );
  getDefaultStore().set(selectedSlider[1], true);
}
export function Surface() {
  const name = params.get('surface');
  if (name === 'invoice-slider') return <InvoiceSlider />;
  if (name === 'expense-slider') return <ExpenseSlider />;
  if (name === 'recurring-expense-slider') return <RecurringExpenseSlider />;
  if (name === 'project-slider') return <ProjectSlider />;
  if (name === 'task-slider') return <TaskSlider />;
  if (name === 'expense-details')
    return (
      <ExpenseDetails
        {...({
          expense: sourceFor('expense'),
          handleChange: noop,
          pageType: 'edit',
          taxInputType: 'by_rate',
        } as unknown as ComponentProps<typeof ExpenseDetails>)}
      />
    );
  if (name === 'recurring-expense-details')
    return (
      <RecurringExpenseDetails
        {...({
          recurringExpense: sourceFor('recurring_expense'),
          handleChange: noop,
          pageType: 'edit',
          taxInputType: 'by_rate',
        } as unknown as ComponentProps<typeof RecurringExpenseDetails>)}
      />
    );
  if (name === 'task-details')
    return (
      <TaskDetails
        {...({
          task: sourceFor('task'),
          handleChange: noop,
          page: 'edit',
        } as unknown as ComponentProps<typeof TaskDetails>)}
      />
    );
  if (name === 'gateways')
    return (
      <Gateways
        client={
          {
            ...resource('client'),
            gateway_tokens: [
              {
                id: 'token',
                company_gateway_id: 'gateway-target',
                gateway_type_id: '1',
                meta: {},
                is_default: true,
              },
            ],
          } as never
        }
      />
    );
  if (name === 'transaction-details')
    return (
      <TransactionDetails
        transactionId="bank_transaction-source"
        setTransactionId={noop}
      />
    );
  if (name === 'project-show')
    return (
      <Routes>
        <Route path="/projects/:id" element={<ProjectShow />} />
      </Routes>
    );
  if (name === 'transactions') return <Transactions />;
  if (name === 'invoice-edit') {
    const invoice = sourceFor('invoice');
    const context = {
      invoice,
      client: invoice.client,
      setInvoice: noop,
      setPayment: noop,
      setIsDefaultTerms: noop,
      setIsDefaultFooter: noop,
      errors: undefined,
    };
    return (
      <Routes>
        <Route element={<Outlet context={context} />}>
          <Route path="/invoices/:id/edit" element={<InvoiceEdit />} />
        </Route>
      </Routes>
    );
  }
  return <CreationActions />;
}
function CreationActions() {
  const transactionActions = useTransactionActions();
  const purchaseActions = usePurchaseActions({ dropdown: true });
  const bulk = usePurchaseBulk();
  const purchase = sourceFor('purchase_order');
  return (
    <>
      <section data-testid="create-invoice">
        {transactionActions[0](sourceFor('bank_transaction') as never)}
      </section>
      <section data-testid="convert-expense">
        {purchaseActions.map((action, index) => (
          <div key={index}>{action(purchase as never)}</div>
        ))}
      </section>
      <section data-testid="view-expense">
        {purchaseActions.map((action, index) => (
          <div key={index}>
            {action({ ...purchase, expense_id: 'expense-target' } as never)}
          </div>
        ))}
      </section>
      <section data-testid="bulk-view-expense">
        {bulk.map((action, index) => (
          <div key={index}>
            {action({
              selectedIds: [purchase.id],
              selectedResources: [
                { ...purchase, expense_id: 'expense-target' },
              ],
              setSelected: noop,
            } as never)}
          </div>
        ))}
      </section>
      <section data-testid="bulk-convert-expense">
        {bulk.map((action, index) => (
          <div key={index}>
            {action({
              selectedIds: [purchase.id],
              selectedResources: [purchase],
              setSelected: noop,
            } as never)}
          </div>
        ))}
      </section>
    </>
  );
}
