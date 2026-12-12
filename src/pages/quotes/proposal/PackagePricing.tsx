import { ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useColorScheme } from '$app/common/colors';
import { InvoiceItem } from '$app/common/interfaces/invoice-item';
import { Quote } from '$app/common/interfaces/quote';
import {
  ProposalOption,
  ProposalPricing,
} from '$app/common/interfaces/quote-proposal';
import { Button, InputField } from '$app/components/forms';
import { Modal } from '$app/components/Modal';
import {
  linkProposalItem,
  proposalPackageAmount,
  unlinkProposalItem,
} from '../common/proposal';

interface Props {
  quote: Quote;
  groupId: string;
  option: ProposalOption;
  pricing: ProposalPricing | undefined;
  updating: boolean;
  canEdit: boolean;
  money: (amount: number) => ReactNode;
  onChange: (change: (current: Quote) => Quote) => void;
}

export function PackagePricing({
  quote,
  groupId,
  option,
  pricing,
  updating,
  canEdit,
  money,
  onChange,
}: Props) {
  const [t] = useTranslation();
  const colors = useColorScheme();
  const [picker, setPicker] = useState(false);
  const [search, setSearch] = useState('');
  const text = (key: string, fallback: string) =>
    t(key, { defaultValue: fallback });
  const items = quote.proposal_offer?.line_items ?? quote.line_items;
  const linked = items.filter((item) =>
    option.item_ids.includes(item.quote_item_id!)
  );
  const name = (item: InvoiceItem) =>
    item.product_key ||
    (item.notes || '').replace(/<[^>]*>/g, '') ||
    text('item', 'Item');
  const amount = proposalPackageAmount(option.item_ids, pricing);
  const owners = new Map(
    quote.proposal?.groups.flatMap((group) =>
      group.options.flatMap((value) =>
        value.item_ids.map((id) => [id, value] as const)
      )
    )
  );
  const price = (item: InvoiceItem) => pricing?.items[item.quote_item_id!];
  const updateItem = (
    id: string,
    field: 'quantity' | 'cost',
    value: string
  ) => {
    if (!canEdit || !Number.isFinite(Number(value))) return;
    onChange((current) => ({
      ...current,
      line_items: current.line_items.map((item) =>
        item.quote_item_id === id ? { ...item, [field]: Number(value) } : item
      ),
    }));
  };
  const actionStyle = {
    borderColor: colors.$24,
    color: colors.$3,
    backgroundColor: colors.$1,
  };

  return (
    <div
      className="rounded border p-3 space-y-3"
      data-cy="proposalPackagePricing"
      aria-busy={updating}
      style={{ borderColor: colors.$24 }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>{text('proposal_package_price', 'Package price')}</span>
        <strong className="text-2xl" data-cy="proposalPackageAmount">
          {!option.item_ids.length
            ? text('proposal_unpriced', 'Not priced yet')
            : amount === undefined
              ? '—'
              : money(amount)}
        </strong>
      </div>
      <p className="text-sm">
        {text(
          'proposal_price_source',
          'Package price = the sum of its linked quote items, after line discounts.'
        )}
      </p>
      <p className="text-sm">
        {pricing?.includes_tax
          ? text('proposal_inclusive_basis', 'Includes tax.')
          : text('proposal_exclusive_basis', 'Before tax.')}{' '}
        {text(
          'proposal_package_adjustments',
          'Required work, extras and quote adjustments appear in the total.'
        )}
      </p>
      {!linked.length && (
        <p role="status">
          {text(
            'proposal_link_before_price',
            'Link a priced quote item to give this package a price.'
          )}
        </p>
      )}
      <Button
        behavior="button"
        type="secondary"
        disabled={!canEdit}
        disableWithoutIcon
        onClick={() => {
          setSearch('');
          setPicker(true);
        }}
      >
        {text('proposal_link_items', 'Link quote items')}
      </Button>
      {linked.map((item) => (
        <div
          key={item.quote_item_id}
          className="border-t pt-3 space-y-2"
          style={{ borderColor: colors.$24 }}
          data-cy="proposalPackageItem"
          role="group"
          aria-label={name(item)}
        >
          <div className="flex justify-between gap-3">
            <div>
              <span>{name(item)}</span>
              <p className="text-xs">
                {text('proposal_quote_line', 'Quote line')}{' '}
                {items.indexOf(item) + 1}
              </p>
            </div>
            <strong>{price(item)?.formatted ?? '—'}</strong>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <InputField
              id={`package-quantity-${item.quote_item_id}`}
              changeOverride
              label={text('quantity', 'Quantity')}
              type="number"
              step="any"
              value={item.quantity}
              debounceTimeout={0}
              disabled={!canEdit}
              onValueChange={(value) =>
                updateItem(item.quote_item_id!, 'quantity', value)
              }
            />
            <InputField
              id={`package-cost-${item.quote_item_id}`}
              changeOverride
              label={text('unit_price', 'Unit price')}
              type="number"
              step="any"
              value={item.cost}
              debounceTimeout={0}
              disabled={!canEdit}
              onValueChange={(value) =>
                updateItem(item.quote_item_id!, 'cost', value)
              }
            />
          </div>
          {Boolean(item.discount) && (
            <p className="text-sm">
              {text('discount', 'Discount')}:{' '}
              {quote.is_amount_discount
                ? money(item.discount)
                : `${item.discount}%`}
            </p>
          )}
          <button
            type="button"
            disabled={!canEdit}
            className="text-sm underline disabled:opacity-50"
            aria-label={`${text('proposal_unlink', 'Unlink')} ${name(item)}`}
            onClick={() =>
              onChange((current) =>
                unlinkProposalItem(
                  current,
                  groupId,
                  option.id,
                  item.quote_item_id!
                )
              )
            }
          >
            {text(
              'proposal_unlink_to_extra',
              'Unlink and leave as an optional addition'
            )}
          </button>
        </div>
      ))}
      {linked.length > 0 && (
        <p className="text-xs">
          {text(
            'proposal_shared_line_price',
            'Quantity and unit price stay linked to the original quote line.'
          )}
        </p>
      )}
      <Modal
        visible={picker}
        onClose={setPicker}
        title={`${text('proposal_link_items', 'Link quote items')} · ${option.title}`}
        size="regular"
        portal
      >
        <p>
          {text(
            'proposal_link_help',
            'Choose the quote items that make up this package. Their existing prices are used automatically.'
          )}
        </p>
        <p>
          {text(
            'proposal_move_required_help',
            'Moving an always-included item into this package makes it conditional on the customer choosing the package. Other required work stays included.'
          )}
        </p>
        <InputField
          id={`proposal-item-search-${option.id}`}
          label={text('proposal_search_items', 'Search quote items')}
          value={search}
          changeOverride
          debounceTimeout={0}
          onValueChange={setSearch}
        />
        <ul
          className="max-h-[50vh] overflow-y-auto divide-y"
          data-cy="proposalItemPicker"
        >
          {items
            .filter((item) =>
              name(item).toLowerCase().includes(search.toLowerCase())
            )
            .map((item) => {
              const owner = owners.get(item.quote_item_id!);
              const isLinked = owner?.id === option.id;
              return (
                <li
                  key={item.quote_item_id}
                  className="py-3"
                  data-cy="proposalItemPickerRow"
                >
                  <div
                    className="flex flex-wrap items-center justify-between gap-3"
                    role="group"
                    aria-label={name(item)}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex justify-between gap-3">
                        <strong>{name(item)}</strong>
                        <strong>{price(item)?.formatted ?? '—'}</strong>
                      </div>
                      <p>
                        {item.quantity} × {price(item)?.unit_price ?? '—'}
                      </p>
                      <p className="text-xs">
                        {text('proposal_quote_line', 'Quote line')}{' '}
                        {items.indexOf(item) + 1} ·{' '}
                        {owner
                          ? `${text('proposal_in_package', 'Package')}: ${owner.title}`
                          : item.is_optional
                            ? text(
                                'proposal_optional_addition',
                                'Independent optional addition'
                              )
                            : text('proposal_fixed_item', 'Always included')}
                      </p>
                    </div>
                    {isLinked ? (
                      <span role="status">
                        {text('proposal_linked', 'Linked')}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!canEdit || Boolean(owner)}
                        className="border rounded px-3 py-2 text-sm disabled:opacity-50"
                        style={actionStyle}
                        aria-label={`${item.is_optional ? text('proposal_link', 'Link') : text('proposal_move', 'Move')} ${name(item)} ${text('proposal_into', 'into')} ${option.title}`}
                        onClick={() =>
                          onChange((current) =>
                            linkProposalItem(
                              current,
                              groupId,
                              option.id,
                              item.quote_item_id!,
                              !item.is_optional
                            )
                          )
                        }
                      >
                        {owner
                          ? text(
                              'proposal_linked_elsewhere',
                              'Linked to another package'
                            )
                          : item.is_optional
                            ? text('proposal_link_item', 'Link item')
                            : text(
                                'proposal_move_to_package',
                                'Move into package'
                              )}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
        </ul>
        {!items.length && (
          <p>
            {text(
              'proposal_add_source_items',
              'Add priced line items in the quote editor, then link them to your packages here.'
            )}
          </p>
        )}
        <div className="flex justify-between items-center gap-3">
          <Link
            className="underline"
            to={quote.id ? `/quotes/${quote.id}/edit` : '/quotes/create'}
          >
            {text('proposal_edit_quote_items', 'Edit quote line items')}
          </Link>
          <Button behavior="button" onClick={() => setPicker(false)}>
            {text('done', 'Done')}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
