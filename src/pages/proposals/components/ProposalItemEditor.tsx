import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, InputField, SelectField } from '$app/components/forms';
import { ProductSelector } from '$app/components/products/ProductSelector';
import {
  customProposalItem,
  ProposalItem,
  proposalItemFromProduct,
  proposalItemIssues,
} from '../common/proposal-item';

interface Props {
  value: ProposalItem;
  items: ProposalItem[];
  onChange: (item: ProposalItem) => void;
  onSave: (item: ProposalItem) => void;
  onCancel?: () => void;
  readOnly?: boolean;
  saveLabel?: string;
}

/** Controlled item editor for the standalone proposal workflow. */
export function ProposalItemEditor({
  value,
  items,
  onChange,
  onSave,
  onCancel,
  readOnly = false,
  saveLabel,
}: Props) {
  const [t] = useTranslation();
  const [validationId, setValidationId] = useState<string>();
  const showErrors = validationId === value.id;
  const text = (key: string, fallback: string) =>
    t(key, { defaultValue: fallback });
  const prefix = `proposal-item-${value.id}`;
  const issues = proposalItemIssues(value, items);
  const change = (next: ProposalItem) => {
    if (!readOnly) onChange(next);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setValidationId(value.id);
    if (!readOnly && !Object.keys(issues).length)
      onSave({ ...value, title: value.title.trim() });
  };
  const parents = items.filter(
    (item) => item.optional_scope === null && item.id !== value.id
  );

  return (
    <form onSubmit={submit} aria-label={text('proposal_item', 'Proposal item')}>
      <fieldset disabled={readOnly} className="space-y-4">
        <ProductSelector
          key={`${value.id}:${value.product_id ?? 'custom'}`}
          label={text('product', 'Product')}
          defaultValue={value.product_key ?? ''}
          withoutAction
          nullable={false}
          onChange={({ resource }) => {
            if (resource) change(proposalItemFromProduct(value, resource));
          }}
          onClearButtonClick={() => change(customProposalItem(value))}
        />
        <div className="flex justify-between items-center gap-3 text-sm">
          <span>
            {text(
              'proposal_product_or_custom',
              'Select a product or enter a custom title below.'
            )}
          </span>
          {value.product_id && (
            <button
              type="button"
              className="underline whitespace-nowrap"
              onClick={() => change(customProposalItem(value))}
            >
              {text('proposal_use_custom_item', 'Use custom item')}
            </button>
          )}
        </div>
        <InputField
          id={`${prefix}-title`}
          label={text('title', 'Title')}
          value={value.title}
          required
          changeOverride
          debounceTimeout={0}
          onValueChange={(title) => change({ ...value, title })}
          errorMessage={
            showErrors && issues.title
              ? text('proposal_title_required', 'Enter an item title.')
              : undefined
          }
        />
        <InputField
          id={`${prefix}-notes`}
          label={text('notes', 'Notes')}
          element="textarea"
          textareaRows={3}
          value={value.notes}
          changeOverride
          debounceTimeout={0}
          onValueChange={(notes) => change({ ...value, notes })}
        />
        <div className="grid grid-cols-2 gap-3">
          <InputField
            id={`${prefix}-quantity`}
            label={text('quantity', 'Quantity')}
            type="number"
            step="any"
            value={value.quantity}
            changeOverride
            debounceTimeout={0}
            onValueChange={(quantity) =>
              change({ ...value, quantity: Number(quantity) })
            }
            errorMessage={
              showErrors && issues.quantity
                ? text(
                    'proposal_positive_quantity',
                    'Enter a quantity above zero.'
                  )
                : undefined
            }
          />
          <InputField
            id={`${prefix}-price`}
            label={text('unit_price', 'Unit price')}
            type="number"
            step="any"
            value={value.unit_price}
            changeOverride
            debounceTimeout={0}
            onValueChange={(unit_price) =>
              change({ ...value, unit_price: Number(unit_price) })
            }
            errorMessage={
              showErrors && issues.unit_price
                ? text('proposal_valid_price', 'Enter a valid price.')
                : undefined
            }
          />
        </div>
        {value.optional_scope && (
          <SelectField
            id={`${prefix}-scope`}
            label={text('proposal_applies_to', 'Applies to')}
            value={
              value.optional_scope.type === 'proposal'
                ? 'proposal'
                : `item:${value.optional_scope.item_id}`
            }
            dismissable={false}
            onValueChange={(scope) =>
              change({
                ...value,
                optional_scope:
                  scope === 'proposal'
                    ? { type: 'proposal' }
                    : { type: 'item', item_id: scope.slice(5) },
              })
            }
            errorMessage={
              showErrors && issues.optional_scope
                ? text(
                    'proposal_choose_parent',
                    'Choose an existing proposal item.'
                  )
                : undefined
            }
          >
            <option value="proposal">
              {text('proposal_entire_proposal', 'Entire proposal')}
            </option>
            {parents.map((item, index) => (
              <option key={item.id} value={`item:${item.id}`}>
                {text('proposal_only_with', 'Only with')}{' '}
                {item.title || text('item', 'Item')}
                {parents.some(
                  (other) => other.id !== item.id && other.title === item.title
                )
                  ? ` (${index + 1})`
                  : ''}
              </option>
            ))}
          </SelectField>
        )}
      </fieldset>
      <div className="flex justify-end gap-2 mt-5">
        {onCancel && (
          <Button behavior="button" type="secondary" onClick={onCancel}>
            {text('cancel', 'Cancel')}
          </Button>
        )}
        <Button behavior="submit" disabled={readOnly} disableWithoutIcon>
          {saveLabel ?? text('save_item', 'Save item')}
        </Button>
      </div>
    </form>
  );
}
