import { FormEvent, useState } from 'react';
import { Edit2, Trash2 } from 'react-feather';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import { useFormatMoney } from '$app/common/hooks/money/useFormatMoney';
import { Button, InputField, SelectField } from '$app/components/forms';
import { ProductSelector } from '$app/components/products/ProductSelector';
import {
  newProposalItem,
  ProposalItem,
  proposalItemFromProduct,
} from '../common/proposal-item';
import {
  addPackageDraftItem,
  mergeProposalItems,
  ProposalPackageDraft,
  proposalItemAmount,
  proposalPackageItems,
  removePackageDraftItem,
} from '../common/proposal-package';
import { ProposalItemEditor } from './ProposalItemEditor';

interface Props {
  value: ProposalPackageDraft;
  items: ProposalItem[];
  onChange: (value: ProposalPackageDraft) => void;
  onSave: (value: ProposalPackageDraft) => void;
  onCancel: () => void;
}

export function ProposalPackageEditor({
  value,
  items,
  onChange,
  onSave,
  onCancel,
}: Props) {
  const [t] = useTranslation();
  const text = (key: string, fallback: string) =>
    t(key, { defaultValue: fallback });
  const colors = useColorScheme();
  const formatMoney = useFormatMoney();
  const money = (amount: number) => formatMoney(amount, undefined, undefined);
  const [submitted, setSubmitted] = useState(false);
  const group = value.group;
  const available = mergeProposalItems(items, value.items);
  const members = proposalPackageItems(group, available);
  const existing = items.filter(
    (item) => !item.optional_scope && !group.item_ids.includes(item.id)
  );
  const amount = members.reduce(
    (sum, item) => sum + proposalItemAmount(item),
    0
  );
  const changeGroup = (change: Partial<typeof group>) =>
    onChange({ ...value, group: { ...group, ...change } });
  const save = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (group.title.trim() && members.length)
      onSave({
        ...value,
        group: {
          ...group,
          title: group.title.trim(),
          item_ids: members.map((item) => item.id),
        },
      });
  };
  const editItem = (item: ProposalItem) =>
    onChange({ ...value, editing_item: structuredClone(item) });

  if (value.editing_item) {
    const editingItem = value.editing_item;
    return (
      <section
        aria-label={text('proposal_package_item_editor', 'Package item editor')}
        className="max-w-xl mx-auto w-full space-y-4"
      >
        <p className="text-sm" style={{ color: colors.$22 }}>
          {text('proposal_item_in_package', 'Item in package')}:{' '}
          {group.title || text('proposal_new_package', 'New package')}
        </p>
        <ProposalItemEditor
          key={editingItem.id}
          value={editingItem}
          items={available}
          onChange={(editing_item) => onChange({ ...value, editing_item })}
          onSave={(item) => onChange(addPackageDraftItem(value, item))}
          onCancel={() => onChange({ ...value, editing_item: null })}
          saveLabel={
            group.item_ids.includes(editingItem.id)
              ? text('proposal_update_package_item', 'Update item')
              : text('proposal_add_to_package', 'Add to package')
          }
        />
      </section>
    );
  }

  return (
    <form
      aria-label={text('proposal_package', 'Package')}
      onSubmit={save}
      className="space-y-6"
    >
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-6">
        <div className="space-y-4">
          <InputField
            id={`package-${group.id}-title`}
            label={text('proposal_package_name', 'Package name')}
            value={group.title}
            required
            changeOverride
            debounceTimeout={0}
            onValueChange={(title) => changeGroup({ title })}
            errorMessage={
              submitted && !group.title.trim()
                ? text(
                    'proposal_package_name_required',
                    'Enter a package name.'
                  )
                : undefined
            }
          />
          <InputField
            id={`package-${group.id}-notes`}
            label={text('description', 'Description')}
            element="textarea"
            textareaRows={3}
            value={group.notes}
            changeOverride
            debounceTimeout={0}
            onValueChange={(notes) => changeGroup({ notes })}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={group.recommended}
              onChange={(event) =>
                changeGroup({ recommended: event.target.checked })
              }
            />
            {text('proposal_recommend_package', 'Recommend this package')}
          </label>
        </div>
        <section
          aria-label={text('proposal_package_contents', 'Included items')}
          className="space-y-4 min-w-0"
        >
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[12rem]">
              <ProductSelector
                label={text('proposal_add_product', 'Add product')}
                defaultValue=""
                nullable={false}
                withoutAction
                clearInputAfterSelection
                onChange={({ resource }) => {
                  if (resource)
                    onChange(
                      addPackageDraftItem(
                        value,
                        proposalItemFromProduct(newProposalItem(), resource)
                      )
                    );
                }}
              />
            </div>
            <Button
              behavior="button"
              type="secondary"
              onClick={() => editItem(newProposalItem())}
            >
              {text('proposal_add_custom_item', 'Add custom item')}
            </Button>
          </div>
          {existing.length > 0 && (
            <SelectField
              id={`package-${group.id}-existing`}
              label={text(
                'proposal_add_existing_item',
                'Add existing proposal item'
              )}
              value=""
              withBlank
              onValueChange={(id) => {
                if (id)
                  changeGroup({
                    item_ids: [...new Set([...group.item_ids, id])],
                  });
              }}
            >
              {existing.map((item, index) => (
                <option key={item.id} value={item.id}>
                  {item.title} · {item.quantity} × {money(item.unit_price)}
                  {existing.some(
                    (other) =>
                      other.id !== item.id && other.title === item.title
                  )
                    ? ` (${index + 1})`
                    : ''}
                </option>
              ))}
            </SelectField>
          )}
          {!members.length && (
            <div
              className="rounded-md border border-dashed p-5 text-sm"
              style={{ borderColor: colors.$24, color: colors.$22 }}
            >
              {text(
                'proposal_package_add_items',
                'Select a product above or add a custom item to build this package.'
              )}
            </div>
          )}
          <div className="space-y-3">
            {members.map((item) => (
              <div
                key={item.id}
                className="rounded-md border p-3 space-y-2"
                style={{ borderColor: colors.$24 }}
                data-cy="proposalPackageEditorItem"
                data-item-id={item.id}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium break-words">{item.title}</p>
                    <p className="text-xs" style={{ color: colors.$22 }}>
                      {item.quantity} × {money(item.unit_price)}
                    </p>
                  </div>
                  <strong className="whitespace-nowrap">
                    {money(proposalItemAmount(item))}
                  </strong>
                </div>
                {item.notes && (
                  <p
                    className="text-sm whitespace-pre-wrap break-words"
                    style={{ color: colors.$22 }}
                  >
                    {item.notes}
                  </p>
                )}
                <div className="flex gap-3">
                  <button
                    type="button"
                    className="inline-flex gap-1 items-center text-sm underline underline-offset-2"
                    aria-label={`${text('proposal_edit_package_item', 'Edit package item')} ${item.title}`}
                    onClick={() => editItem(item)}
                  >
                    <Edit2 size={13} aria-hidden="true" />
                    {text('edit', 'Edit')}
                  </button>
                  <button
                    type="button"
                    className="inline-flex gap-1 items-center text-sm"
                    aria-label={`${text('proposal_remove_from_package', 'Remove from package')} ${item.title}`}
                    onClick={() =>
                      onChange(removePackageDraftItem(value, item.id))
                    }
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    {text('remove', 'Remove')}
                  </button>
                </div>
              </div>
            ))}
          </div>
          {submitted && !members.length && (
            <p role="alert" className="text-sm text-red-600">
              {text(
                'proposal_package_item_required',
                'Choose at least one item.'
              )}
            </p>
          )}
          <div
            className="border-t pt-4 space-y-1"
            style={{ borderColor: colors.$24 }}
          >
            <div className="flex justify-between gap-3 font-medium">
              <span>{text('proposal_package_price', 'Package price')}</span>
              <span data-cy="proposalPackageEditorPrice">{money(amount)}</span>
            </div>
            <p className="text-xs" style={{ color: colors.$22 }}>
              {text(
                'proposal_package_sum_hint',
                'Calculated from item quantities and unit prices.'
              )}
            </p>
          </div>
        </section>
      </div>
      <div
        className="flex justify-end gap-2 border-t pt-4"
        style={{ borderColor: colors.$24 }}
      >
        <Button behavior="button" type="secondary" onClick={onCancel}>
          {text('cancel', 'Cancel')}
        </Button>
        <Button behavior="submit">
          {text('proposal_save_package', 'Save package')}
        </Button>
      </div>
    </form>
  );
}
