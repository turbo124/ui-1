import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createInstance } from 'i18next';
import { useAtomValue } from 'jotai';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { Provider } from 'react-redux';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { assigned } from '$app/common/guards/guards/assigned';
import { or } from '$app/common/guards/guards/or';
import { permission } from '$app/common/guards/guards/permission';
import type { CompanyUser } from '$app/common/interfaces/company-user';
import type { Expense } from '$app/common/interfaces/expense';
import type { Payment, Paymentable } from '$app/common/interfaces/payment';
import type { User } from '$app/common/interfaces/user';
import { ContactEmailModal } from '$app/components/emails/ContactEmailModal';
import { AddToInvoiceAction } from '$app/pages/expenses/common/components/AddToInvoiceAction';
import { invoiceAtom } from '$app/pages/invoices/common/atoms';
import { PaymentOverviewInvoice } from '$app/pages/payments/edit/PaymentOverviewInvoice';

const params = new URLSearchParams(location.search);
const scenario = params.get('scenario') || 'payment';
const entity = params.get('entity') || 'invoice';
const access = params.get('access') || 'creator';
const currentUser = { id: 'review-user', created_at: 1 } as User;
const target = {
  id: `${entity}-target`,
  number: `${entity.toUpperCase()}-001`,
  name: 'Related record',
  user_id: access === 'creator' ? currentUser.id : 'another-user',
  assigned_user_id: access === 'assignee' ? currentUser.id : '',
  amount: 100,
  line_items: [],
  client: {
    id: 'client-target',
    country_id: '840',
    settings: { currency_id: '1' },
  },
};

const companyUser = {
  permissions: JSON.stringify([
    'view_payment',
    'edit_expense',
    ...(access === 'permission' || access === 'edit' ? [`edit_${entity}`] : []),
    ...(access === 'view' ? [`view_${entity}`] : []),
  ]),
  is_admin: access === 'admin',
  is_owner: access === 'owner',
  company: {
    id: 'review-company',
    settings: { country_id: '840', currency_id: '1' },
  },
} as CompanyUser;

const store = configureStore({
  reducer: () => ({
    companyUsers: { currentIndex: 0, api: [companyUser] },
    user: { user: currentUser },
  }),
});
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: Infinity } },
});
queryClient.setQueryData(['/api/v1/statics'], {
  countries: [],
  currencies: [],
  date_formats: [],
});

// This is API fixture data, not a replacement permission implementation.
// Playwright fulfills the real assigned() guard and invoice-list requests.
document.documentElement.dataset.target = JSON.stringify(target);

const payment = {
  id: 'payment-target',
  client: target.client,
  currency_id: '1',
  invoices: entity === 'invoice' ? [target] : [],
  credits: entity === 'credit' ? [target] : [],
} as unknown as Payment;
const paymentable = {
  invoice_id: entity === 'invoice' ? target.id : '',
  credit_id: entity === 'credit' ? target.id : '',
  amount: 100,
  refunded: 0,
  created_at: 1_700_000_000,
} as Paymentable;
const expense = {
  id: 'expense-target',
  client_id: 'client-target',
  invoice_id: '',
  should_be_invoiced: true,
  currency_id: '1',
  amount: 25,
  public_notes: 'Expense to bill',
  tax_rate1: 0,
  tax_rate2: 0,
  tax_rate3: 0,
} as Expense;

function Fixture() {
  const location = useLocation();
  const invoice = useAtomValue(invoiceAtom);
  const [routeAccess, setRouteAccess] = useState('pending');
  const [modalVisible, setModalVisible] = useState(true);

  useEffect(() => {
    // These are the production permission/assignment guards used by the
    // client/vendor edit routes and the invoice/credit parent routes.
    void or(
      permission(`edit_${entity}` as Parameters<typeof permission>[0]),
      assigned(`/api/v1/${entity}s/:id`)
    )({
      companyUser,
      user: currentUser,
      queryClient,
      params: { id: target.id },
      settingsLevel: 'company',
    }).then((allowed) => setRouteAccess(allowed ? 'allowed' : 'denied'));
  }, []);

  return (
    <main data-testid="ready">
      <output data-testid="route-access">{routeAccess}</output>
      <output data-testid="location">
        {location.pathname}
        {location.search}
      </output>
      <output data-testid="invoice-expense-ids">
        {JSON.stringify(
          invoice?.line_items.map((line) => line.expense_id) || []
        )}
      </output>
      {scenario === 'payment' && (
        <PaymentOverviewInvoice payment={payment} paymentable={paymentable} />
      )}
      {scenario === 'expense' && <AddToInvoiceAction expenses={[expense]} />}
      {scenario === 'email' && (
        <ContactEmailModal
          visible={modalVisible}
          relation={entity as 'client' | 'vendor'}
          relationId={target.id}
          relationResource={target as never}
          onClose={() => setModalVisible(false)}
        />
      )}
    </main>
  );
}

const i18n = createInstance();
void i18n
  .init({
    lng: 'en',
    resources: {
      en: {
        translation: {
          action_add_to_invoice: 'Add to invoice',
          contact_email: 'Contact email',
          client_email_not_set: 'Client email not set',
          vendor_email_not_set: 'Vendor email not set',
          edit_client: 'Edit client',
          edit_vendor: 'Edit vendor',
        },
      },
    },
  })
  .then(() => {
    createRoot(document.getElementById('root')!).render(
      <Provider store={store}>
        <QueryClientProvider client={queryClient}>
          <I18nextProvider i18n={i18n}>
            <MemoryRouter
              initialEntries={['/review']}
              future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
            >
              <Fixture />
            </MemoryRouter>
          </I18nextProvider>
        </QueryClientProvider>
      </Provider>
    );
  });
