import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from 'i18next';
import { getDefaultStore } from 'jotai';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { Provider } from 'react-redux';
import { MemoryRouter, useLocation } from 'react-router-dom';
import {
  preferencesDefaults,
  reactSettingsAtom,
} from '$app/common/hooks/useReactSettings';
import {
  Notifications,
  notificationsAtom,
} from '$app/components/Notifications';
import { previewAtom } from '$app/pages/reports/common/components/Preview';
import { Activities, Columns, PaymentTerms, Report } from './cases';
import { Emails } from './email-cases';
import { Integrations } from './integration-cases';
import { PermissionMatrix } from './matrix';
import { entities, params, permissions, resource, role, userId } from './model';
import { Surface, sourceFor } from './surface-cases';
import '$app/resources/css/app.css';

const company = {
  id: 'cta-company',
  settings: {
    country_id: '840',
    currency_id: '1',
    payment_terms: '30',
    pdf_variables: { total_columns: [] },
    e_invoice_type: 'PEPPOL',
  },
  tax_data: { acts_as_sender: true },
  custom_fields: {},
  users: [],
};
const user = { id: userId, created_at: 1, company_user: { settings: {} } };
const companyUser = {
  permissions: JSON.stringify(permissions),
  is_admin: role === 'admin',
  is_owner: role === 'owner',
  company,
  account: { plan: 'enterprise', plan_expires: 4102444800 },
};
const store = configureStore({
  reducer: () => ({
    companyUsers: { currentIndex: 0, api: [companyUser], changes: { company } },
    user: { user, changes: {} },
    company: { changes: company },
    settings: {
      darkMode: false,
      activeSettings: { name: 'Company', level: 'company' },
    },
  }),
});
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: Infinity } },
});
queryClient.setQueryData(['/api/v1/statics'], {
  countries: [],
  currencies: [],
  date_formats: [],
  gateways: [],
});
getDefaultStore().set(reactSettingsAtom, {
  show_pdf_preview: false,
  react_notification_link: true,
  preferences: { ...preferencesDefaults, enable_public_notifications: true },
  show_advanced_invoice_editor: true,
  react_table_columns: {
    task: ['status'],
    invoice: ['project', 'recurring_invoice'],
    expense: ['project', 'transaction'],
    purchaseOrder: ['vendor', 'expense', 'contact_name'],
    transaction: ['invoices', 'expense'],
    client: ['group'],
    clientDocument: ['linked_to'],
  } as never,
});
getDefaultStore().set(previewAtom, {
  columns: [{ identifier: 'credit.number', display_value: 'Credit' }],
  rows: [
    [
      {
        identifier: 'credit.number',
        entity: 'credit',
        id: 'credit-target',
        hashed_id: null,
        value: 'credit-target',
        display_value: 'Credit 001',
      },
    ],
  ],
});
getDefaultStore().set(
  notificationsAtom,
  (
    [
      'invoiceWasPaid',
      'invoiceWasViewed',
      'creditWasCreated',
      'creditWasUpdated',
      'paymentWasUpdated',
    ] as const
  ).map((notificationType) => ({
    label: 'Notification',
    date: 1700000000,
    readAt: null,
    link: null,
    displayLabel: {
      notificationType,
      invoiceId: 'invoice-target',
      invoiceNumber: 'INVOICE-001',
      invoiceOwner: params.get('missing-owner')
        ? undefined
        : resource('invoice'),
      clientId: 'client-target',
      clientName: 'Client label',
      clientOwner: params.get('missing-owner') ? undefined : resource('client'),
      creditId: 'credit-target',
      creditNumber: 'CREDIT-001',
      creditOwner: params.get('missing-owner') ? undefined : resource('credit'),
      paymentId: 'payment-target',
      paymentNumber: 'PAYMENT-001',
      paymentOwner: params.get('missing-owner')
        ? undefined
        : resource('payment'),
    },
  }))
);
document.documentElement.dataset.targets = JSON.stringify(
  Object.fromEntries(entities.map((entity) => [entity, resource(entity)]))
);
document.documentElement.dataset.sources = JSON.stringify(
  Object.fromEntries(
    [
      'invoice',
      'expense',
      'recurring_expense',
      'project',
      'task',
      'bank_transaction',
    ].map((entity) => [entity, sourceFor(entity)])
  )
);
function Fixture() {
  const location = useLocation();
  const scenario = params.get('scenario') || 'matrix';
  return (
    <main>
      <output data-testid="location">
        {location.pathname}
        {location.search}
      </output>
      <div data-testid="ready">
        {scenario === 'surface' ? (
          <Surface />
        ) : scenario === 'emails' ? (
          <Emails />
        ) : scenario === 'integrations' ? (
          <Integrations />
        ) : scenario === 'notifications' ? (
          <Notifications />
        ) : scenario === 'matrix' ? (
          <PermissionMatrix />
        ) : scenario === 'columns' ? (
          <Columns />
        ) : scenario === 'activities' ? (
          <Activities />
        ) : scenario === 'report' ? (
          <Report />
        ) : (
          <PaymentTerms />
        )}
      </div>
    </main>
  );
}
void i18n
  .init({
    lng: 'en',
    resources: {
      en: {
        translation: {
          activity_9000:
            ':client :invoice :payment :credit :quote :task :recurring_invoice :recurring_expense :purchase_order :expense :vendor :contact :subscription :notes',
          configure: 'Configure',
          notification_invoice_paid_subject: ':invoice :client',
          notification_invoice_viewed_subject: ':invoice :client',
          notification_credit_created_subject: ':invoice :client',
          edit_client: 'Edit client',
          edit_vendor: 'Edit vendor',
        },
      },
    },
  })
  .then(() =>
    createRoot(document.getElementById('root')!).render(
      <Provider store={store}>
        <QueryClientProvider client={queryClient}>
          <I18nextProvider i18n={i18n}>
            <MemoryRouter
              initialEntries={[
                params.get('surface') === 'project-show'
                  ? '/projects/project-source'
                  : params.get('surface') === 'invoice-edit'
                    ? '/invoices/invoice-source/edit'
                    : params.get('surface') === 'transactions'
                      ? '/transactions'
                      : '/review',
              ]}
              future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
            >
              <Fixture />
            </MemoryRouter>
          </I18nextProvider>
        </QueryClientProvider>
      </Provider>
    )
  );
