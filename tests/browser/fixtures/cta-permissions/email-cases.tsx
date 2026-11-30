import { EmailCreditAction } from '$app/pages/credits/common/components/EmailCreditAction';
import { SendEmailBulkAction as CreditBulk } from '$app/pages/credits/common/components/SendEmailBulkAction';
import { NeedsAttentionRow } from './private-components';
import { EmailInvoiceAction } from '$app/pages/invoices/common/components/EmailInvoiceAction';
import { SendEmailBulkAction as InvoiceBulk } from '$app/pages/invoices/common/components/SendEmailBulkAction';
import { EmailPurchaseOrderAction } from '$app/pages/purchase-orders/common/components/EmailPurchaseOrderAction';
import { SendEmailBulkAction as PurchaseOrderBulk } from '$app/pages/purchase-orders/common/components/SendEmailBulkAction';
import { EmailQuoteAction } from '$app/pages/quotes/common/components/EmailQuoteAction';
import { SendEmailBulkAction as QuoteBulk } from '$app/pages/quotes/common/components/SendEmailBulkAction';
import { SendNowAction } from '$app/pages/recurring-invoices/common/components/SendNowAction';
import invoiceFixture from '$tests/helpers/data/invoice';
import { resource, userId } from './model';

const sourceData = {
  ...invoiceFixture,
  ...resource('source'),
  // Parent ownership must never grant edit access to the related record.
  user_id: userId,
  assigned_user_id: '',
  client: resource('client'),
  vendor: resource('vendor'),
};
const source = sourceData as never;
// The missing-email target is the second selected record. The first record's
// related client/vendor is editable, but has an email and needs no repair.
const ready = {
  ...sourceData,
  id: 'email-ready-source',
  client_id: 'first-client',
  vendor_id: 'first-vendor',
  client: {
    ...resource('client'),
    id: 'first-client',
    user_id: userId,
    assigned_user_id: '',
    contacts: [{ id: 'first-client-contact', email: 'first@example.test' }],
  },
  vendor: {
    ...resource('vendor'),
    id: 'first-vendor',
    user_id: userId,
    assigned_user_id: '',
    contacts: [{ id: 'first-vendor-contact', email: 'first@example.test' }],
  },
} as never;
const selected = [ready, source];
const selectedIds = ['email-ready-source', sourceData.id];
const noop = () => {};
export function Emails() {
  return (
    <>
      <section data-testid="email-invoice">
        <EmailInvoiceAction invoice={source} isDropdown />
      </section>
      <section data-testid="email-credit">
        <EmailCreditAction credit={source} isDropdown />
      </section>
      <section data-testid="email-quote">
        <EmailQuoteAction quote={source} isDropdown />
      </section>
      <section data-testid="email-purchase-order">
        <EmailPurchaseOrderAction purchaseOrder={source} isDropdown />
      </section>
      <section data-testid="bulk-invoice">
        <InvoiceBulk invoices={selected} setSelected={noop} />
      </section>
      <section data-testid="bulk-credit">
        <CreditBulk
          selectedIds={selectedIds}
          selectedCredits={selected}
          setSelected={noop}
        />
      </section>
      <section data-testid="bulk-quote">
        <QuoteBulk
          selectedIds={selectedIds}
          selectedQuotes={selected}
          setSelected={noop}
        />
      </section>
      <section data-testid="bulk-purchase-order">
        <PurchaseOrderBulk
          selectedIds={selectedIds}
          selectedPurchaseOrders={selected}
          setSelected={noop}
        />
      </section>
      <section data-testid="send-now">
        <SendNowAction recurringInvoice={source}>
          <button>Send now</button>
        </SendNowAction>
      </section>
      <section data-testid="reminder">
        <NeedsAttentionRow
          invoice={source}
          canRemind
          showRemindSlot
          showPaymentSlot={false}
        />
      </section>
    </>
  );
}
