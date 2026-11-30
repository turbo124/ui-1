import { Outlet, Route, Routes } from 'react-router-dom';
import { Details as ClientDetails } from '$app/pages/clients/show/components/Details';
import CreditEInvoice from '$app/pages/credits/edit/components/EInvoice';
import InvoiceEInvoice from '$app/pages/invoices/edit/components/EInvoice';
import Verifactu from '$app/pages/invoices/edit/components/Verifactu';
import RecurringEInvoice from '$app/pages/recurring-invoices/edit/components/EInvoice';
import invoiceFixture from '$tests/helpers/data/invoice';
import { resource } from './model';

const source = {
  ...invoiceFixture,
  ...resource('source'),
  status_id: '1',
  client: resource('client'),
  e_invoice: {},
};
const noop = () => {};
const context = {
  invoice: source,
  credit: source,
  recurringInvoice: source,
  setInvoice: noop,
  setCredit: noop,
  setRecurringInvoice: noop,
  triggerValidationQuery: false,
  setTriggerValidationQuery: noop,
  eInvoiceValidationEntityResponse: {
    invoice: ['Invoice missing field'],
    credit: ['Credit missing field'],
    client: [{ label: 'Client field' }],
    company: [{ label: 'Company field' }],
    passes: false,
  },
};
export function Integrations() {
  return (
    <Routes>
      <Route element={<Outlet context={context} />}>
        <Route
          path="*"
          element={
            <>
              <section data-testid="invoice-einvoice">
                <InvoiceEInvoice />
              </section>
              <section data-testid="credit-einvoice">
                <CreditEInvoice />
              </section>
              <section data-testid="recurring-einvoice">
                <RecurringEInvoice />
              </section>
              <section data-testid="verifactu">
                <Verifactu />
              </section>
              <section data-testid="client-details">
                <ClientDetails client={resource('client') as never} />
              </section>
            </>
          }
        />
      </Route>
    </Routes>
  );
}
