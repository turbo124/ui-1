import { ReactNode } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Columns,
  Copy,
  Edit2,
  Grid,
  List,
  Plus,
  Trash2,
} from 'react-feather';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import { useFormatMoney } from '$app/common/hooks/money/useFormatMoney';
import { Button } from '$app/components/forms';
import { ProposalDraft, proposalPreviewItems } from '../common/proposal-draft';
import { ProposalItem } from '../common/proposal-item';
import {
  ProposalPackage,
  ProposalStyle,
  proposalComparisonRows,
  proposalItemAmount,
  proposalPricing,
} from '../common/proposal-package';

interface Props {
  draft: ProposalDraft;
  notice?: ReactNode;
  onAddItem: () => void;
  onAddOption: (parent?: ProposalItem) => void;
  onEditItem: (item: ProposalItem) => void;
  onRemoveItem: (item: ProposalItem) => void;
  onCreatePackage: () => void;
  onEditPackage: (group: ProposalPackage) => void;
  onClonePackage: (group: ProposalPackage) => void;
  onRemovePackage: (group: ProposalPackage) => void;
  onMovePackage: (id: string, direction: -1 | 1) => void;
  onStyleChange: (style: ProposalStyle) => void;
  onSelectPackage: (id: string) => void;
  onToggleOption: (id: string, selected: boolean) => void;
}

export function ProposalPreview({
  draft,
  notice,
  onAddItem,
  onAddOption,
  onEditItem,
  onRemoveItem,
  onCreatePackage,
  onEditPackage,
  onClonePackage,
  onRemovePackage,
  onMovePackage,
  onStyleChange,
  onSelectPackage,
  onToggleOption,
}: Props) {
  const [t] = useTranslation();
  const text = (key: string, fallback: string) =>
    t(key, { defaultValue: fallback });
  const colors = useColorScheme();
  const formatMoney = useFormatMoney();
  const money = (amount: number) =>
    Number.isFinite(amount) ? formatMoney(amount, undefined, undefined) : '—';
  const items = proposalPreviewItems(draft);
  const pricing = proposalPricing(
    items,
    draft.packages,
    draft.selected_package_id,
    draft.selected
  );
  const border = { borderColor: colors.$24 };
  const quiet = { color: colors.$22 };
  const styles = [
    {
      value: 'detailed',
      label: text('proposal_style_detailed', 'Detailed'),
      icon: List,
    },
    {
      value: 'packages',
      label: text('proposal_style_packages', 'Packages'),
      icon: Grid,
    },
    {
      value: 'comparison',
      label: text('proposal_style_comparison', 'Comparison'),
      icon: Columns,
    },
  ] as const;
  const iconAction = (
    label: string,
    Icon: typeof Edit2,
    onClick: () => void,
    caption?: string
  ) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex items-center gap-1 p-2 rounded border text-sm font-normal focus-visible:ring-2"
      style={border}
    >
      <Icon size={14} aria-hidden="true" />
      {caption && <span>{caption}</span>}
    </button>
  );
  const addOption = (parent?: ProposalItem) => (
    <button
      type="button"
      onClick={() => onAddOption(parent)}
      className="inline-flex items-center gap-1 text-sm underline underline-offset-2"
    >
      <Plus size={13} aria-hidden="true" />
      {text('proposal_add_optional_item', 'Add optional item')}
    </button>
  );
  const option = (item: ProposalItem, active = true) => (
    <div
      key={item.id}
      className="space-y-1 py-2 font-normal"
      data-cy="proposalOptionalItem"
      data-item-id={item.id}
    >
      <div className="flex justify-between gap-3 items-start">
        <label className="flex gap-2 items-start min-w-0">
          <input
            type="checkbox"
            className="mt-1"
            disabled={!active}
            checked={active && draft.selected.includes(item.id)}
            aria-label={`${text('include', 'Include')} ${item.title}`}
            onChange={(event) => onToggleOption(item.id, event.target.checked)}
          />
          <span className="break-words">{item.title}</span>
        </label>
        <span className="whitespace-nowrap font-medium">
          {money(proposalItemAmount(item))}
        </span>
      </div>
      {item.notes && (
        <p className="text-sm whitespace-pre-wrap break-words" style={quiet}>
          {item.notes}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="text-sm underline underline-offset-2"
          aria-label={`${text('edit', 'Edit')} ${item.title}`}
          onClick={() => onEditItem(item)}
        >
          {text('edit', 'Edit')}
        </button>
        <button
          type="button"
          className="text-sm inline-flex items-center gap-1"
          aria-label={`${text('remove', 'Remove')} ${item.title}`}
          onClick={() => onRemoveItem(item)}
        >
          <Trash2 size={13} aria-hidden="true" />
          {text('remove', 'Remove')}
        </button>
      </div>
    </div>
  );
  const itemContent = (
    item: ProposalItem,
    active = true,
    showPrice = true,
    labelActions = false
  ) => {
    const children = items.filter(
      (other) =>
        other.optional_scope?.type === 'item' &&
        other.optional_scope.item_id === item.id
    );
    return (
      <>
        <div className="flex justify-between gap-3 items-start">
          <h4 className="font-medium min-w-0 break-words">{item.title}</h4>
          {showPrice && (
            <strong className="whitespace-nowrap">
              {money(proposalItemAmount(item))}
            </strong>
          )}
        </div>
        {item.notes && (
          <p
            className="text-sm whitespace-pre-wrap break-words font-normal"
            style={quiet}
          >
            {item.notes}
          </p>
        )}
        {item.quantity !== 1 && (
          <p className="text-xs font-normal" style={quiet}>
            {item.quantity} × {money(item.unit_price)}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {iconAction(
            `${labelActions ? text('proposal_edit_item', 'Edit item') : text('edit', 'Edit')} ${item.title}`,
            Edit2,
            () => onEditItem(item),
            labelActions ? text('proposal_edit_item', 'Edit item') : undefined
          )}
          {iconAction(
            `${labelActions ? text('proposal_remove_item', 'Remove item') : text('remove', 'Remove')} ${item.title}`,
            Trash2,
            () => onRemoveItem(item),
            labelActions
              ? text('proposal_remove_item', 'Remove item')
              : undefined
          )}
          {draft.items.some((saved) => saved.id === item.id) && addOption(item)}
        </div>
        {children.length > 0 && (
          <div className="border-l-2 pl-3 mt-3 text-left" style={border}>
            <p className="text-xs font-medium" style={quiet}>
              {text('proposal_optional_for_item', 'Optional for this item')}
            </p>
            {children.map((child) => option(child, active))}
          </div>
        )}
      </>
    );
  };
  const packageHeader = (
    group: (typeof pricing.groups)[number],
    index: number
  ) => (
    <div className="space-y-3">
      <div className="min-h-[2rem] flex items-center justify-between gap-2">
        <div>
          {group.recommended && (
            <span
              className="inline-flex rounded-full px-2 py-1 text-xs font-medium"
              style={{ backgroundColor: colors.$7 }}
            >
              {text('recommended', 'Recommended')}
            </span>
          )}
        </div>
        <div
          role="group"
          aria-label={t('proposal_package_order', {
            defaultValue: 'Order of {{name}}',
            name: group.title,
          })}
          className="flex gap-1"
        >
          {([-1, 1] as const).map((direction) => {
            const label =
              direction === -1
                ? t('proposal_move_package_earlier', {
                    defaultValue: 'Move {{name}} earlier',
                    name: group.title,
                  })
                : t('proposal_move_package_later', {
                    defaultValue: 'Move {{name}} later',
                    name: group.title,
                  });
            const Icon =
              draft.style === 'detailed'
                ? direction === -1
                  ? ChevronUp
                  : ChevronDown
                : direction === -1
                  ? ChevronLeft
                  : ChevronRight;
            return (
              <button
                key={direction}
                type="button"
                aria-label={label}
                title={label}
                disabled={
                  direction === -1
                    ? index === 0
                    : index === pricing.groups.length - 1
                }
                className="rounded border p-2 disabled:opacity-30 disabled:cursor-not-allowed focus-visible:ring-2"
                style={border}
                onClick={(event) => {
                  const button = event.currentTarget;
                  const controls = button.parentElement;
                  onMovePackage(group.id, direction);
                  requestAnimationFrame(() => {
                    const target = button.disabled
                      ? controls?.querySelector<HTMLButtonElement>(
                          'button:not(:disabled)'
                        )
                      : button;
                    target?.focus({ preventScroll: true });
                  });
                }}
              >
                <Icon size={14} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-lg font-medium break-words min-w-0">
          {group.title}
        </h3>
        <div className="flex gap-1 shrink-0">
          {iconAction(
            `${text('proposal_edit_package', 'Edit package')} ${group.title}`,
            Edit2,
            () => onEditPackage(group)
          )}
          {iconAction(
            `${text('proposal_clone_package', 'Clone package')} ${group.title}`,
            Copy,
            () => onClonePackage(group),
            text('clone', 'Clone')
          )}
          {iconAction(
            `${text('proposal_remove_package', 'Remove package')} ${group.title}`,
            Trash2,
            () => onRemovePackage(group)
          )}
        </div>
      </div>
      {group.notes && (
        <p
          className="text-sm font-normal whitespace-pre-wrap break-words"
          style={quiet}
        >
          {group.notes}
        </p>
      )}
      <p className="text-2xl font-medium" data-cy="proposalPackagePrice">
        {group.items.length ? money(group.amount) : '—'}
      </p>
      {!group.items.length && (
        <p className="text-sm">
          {text(
            'proposal_package_empty',
            'Edit this package to choose its items.'
          )}
        </p>
      )}
      <button
        type="button"
        disabled={!group.items.length}
        className="w-full rounded-md border px-3 py-2 text-sm font-medium disabled:opacity-50"
        style={{
          borderColor: colors.$24,
          backgroundColor:
            draft.selected_package_id === group.id ? colors.$18 : colors.$1,
          color: draft.selected_package_id === group.id ? colors.$1 : colors.$3,
        }}
        aria-label={`${text('proposal_select_package', 'Select package')} ${group.title}`}
        aria-pressed={draft.selected_package_id === group.id}
        onClick={() => onSelectPackage(group.id)}
      >
        {draft.selected_package_id === group.id
          ? text('selected', 'Selected')
          : text('proposal_select_this_package', 'Select package')}
      </button>
    </div>
  );
  const comparisonRows = proposalComparisonRows(pricing.groups);
  const extras = items.filter(
    (item) => item.optional_scope?.type === 'proposal'
  );

  return (
    <section
      className="rounded-md border p-4 sm:p-5 min-w-0 space-y-6"
      style={{ ...border, backgroundColor: colors.$1 }}
      aria-label={text('proposal_preview', 'Proposal preview')}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-medium">
            {text('proposal_preview', 'Proposal preview')}
          </h2>
          <div className="flex flex-wrap gap-2">
            <Button
              behavior="button"
              type="secondary"
              onClick={onCreatePackage}
            >
              {text('proposal_create_package', 'Create package')}
            </Button>
          </div>
        </div>
        <div
          role="group"
          aria-label={text('proposal_preview_style', 'Preview style')}
          className="inline-flex flex-wrap gap-1 rounded-lg border p-1"
          style={border}
        >
          {styles.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={draft.style === value}
              onClick={() => onStyleChange(value)}
              className="inline-flex gap-2 items-center rounded-md px-3 py-2 text-sm"
              style={{
                backgroundColor:
                  draft.style === value ? colors.$7 : 'transparent',
              }}
            >
              <Icon size={14} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>
      {notice}
      <section
        aria-label={text('proposal_always_included', 'Always included')}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="font-medium">
              {text('proposal_always_included', 'Always included')}
            </h3>
            <p className="text-sm" style={quiet}>
              {text(
                'proposal_always_included_hint',
                'Required items included regardless of package selection.'
              )}
            </p>
          </div>
          <Button behavior="button" type="secondary" onClick={onAddItem}>
            <Plus size={14} aria-hidden="true" />
            <span>{text('add_item', 'Add item')}</span>
          </Button>
        </div>
        {!pricing.shared.length && (
          <p className="text-sm" style={quiet}>
            {text(
              'proposal_no_included_items',
              'Add any required items here, such as setup or delivery.'
            )}
          </p>
        )}
        {pricing.shared.map((item) => (
          <section
            key={item.id}
            className="border-b rounded-md p-3 space-y-2"
            style={{
              ...border,
              backgroundColor:
                draft.editing.id === item.id ? colors.$7 : undefined,
            }}
            data-cy="proposalIncludedItem"
            data-item-id={item.id}
          >
            {itemContent(item, true, true, true)}
          </section>
        ))}
      </section>
      {draft.style !== 'detailed' && !pricing.groups.length && (
        <div
          className="rounded-md border border-dashed p-5 space-y-3"
          style={border}
        >
          <h3 className="font-medium">
            {text(
              'proposal_style_needs_packages',
              'Group items into packages to compare them'
            )}
          </h3>
          <p className="text-sm" style={quiet}>
            {text(
              'proposal_style_needs_packages_hint',
              'Create packages from your priced items. Switch styles at any time; the contents and prices stay the same.'
            )}
          </p>
          <button
            type="button"
            className="text-sm underline underline-offset-2"
            onClick={onCreatePackage}
          >
            {text('proposal_create_package', 'Create package')}
          </button>
        </div>
      )}
      {pricing.groups.length > 0 && (
        <section
          aria-label={text('proposal_package_choices', 'Package choices')}
          className="space-y-4"
        >
          <div className="space-y-1">
            <h3 className="font-medium">
              {text('proposal_choose_package', 'Choose one package')}
            </h3>
            <p className="text-sm" style={quiet}>
              {text(
                'proposal_shared_items_hint',
                'Package prices come from their items. Always-included items and selected add-ons are added to your total.'
              )}
            </p>
          </div>
          {draft.style === 'comparison' ? (
            <div
              role="region"
              aria-label={text(
                'proposal_package_comparison',
                'Package comparison'
              )}
              tabIndex={0}
              className="overflow-x-auto rounded-md border"
              style={border}
            >
              <table
                className="w-full table-fixed text-sm text-left"
                style={{ minWidth: `${220 + pricing.groups.length * 210}px` }}
              >
                <caption className="sr-only">
                  {text(
                    'proposal_compare_contents',
                    'Compare package contents and prices'
                  )}
                </caption>
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="p-4 align-bottom"
                      style={{ width: 220 }}
                    >
                      {text('proposal_package_contents', 'Included items')}
                    </th>
                    {pricing.groups.map((group, index) => (
                      <th
                        key={group.id}
                        scope="col"
                        className="p-4 align-top border-l"
                        style={{
                          ...border,
                          backgroundColor: group.recommended
                            ? colors.$7
                            : undefined,
                        }}
                        data-cy="proposalPackage"
                        data-package-id={group.id}
                      >
                        {packageHeader(group, index)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {comparisonRows.map((row) => {
                    const item =
                      row.members[draft.selected_package_id ?? ''] ?? row.item;
                    return (
                      <tr
                        key={row.id}
                        className="border-t"
                        style={border}
                        data-cy="proposalComparisonItem"
                        data-item-id={item.id}
                      >
                        <th scope="row" className="p-4 align-top space-y-2">
                          {itemContent(
                            item,
                            pricing.activeIds.has(item.id),
                            false
                          )}
                        </th>
                        {pricing.groups.map((group) => {
                          const member = row.members[group.id];
                          return (
                            <td
                              key={group.id}
                              className="p-4 border-l align-top text-center"
                              style={border}
                            >
                              {member ? (
                                <span>
                                  {member.title !== item.title && (
                                    <span className="block text-xs mb-1">
                                      {member.title}
                                    </span>
                                  )}
                                  <span aria-hidden="true">✓ </span>
                                  {member.quantity} × {money(member.unit_price)}
                                </span>
                              ) : (
                                <span
                                  aria-label={text(
                                    'proposal_not_included',
                                    'Not included'
                                  )}
                                >
                                  —
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div
              className={
                draft.style === 'packages'
                  ? 'grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))]'
                  : 'space-y-4'
              }
            >
              {pricing.groups.map((group, index) => (
                <article
                  key={group.id}
                  className="rounded-lg border p-4 min-w-0 space-y-4"
                  style={{ ...border, borderWidth: group.recommended ? 2 : 1 }}
                  data-cy="proposalPackage"
                  data-package-id={group.id}
                >
                  {packageHeader(group, index)}
                  <div className="space-y-4 border-t pt-4" style={border}>
                    {group.items.map((item) => (
                      <div
                        key={item.id}
                        className="space-y-2"
                        data-cy="proposalPackageItem"
                        data-item-id={item.id}
                      >
                        {itemContent(
                          item,
                          draft.selected_package_id === group.id
                        )}
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}
          {!draft.selected_package_id && (
            <p role="status" className="text-sm">
              {text(
                'proposal_choose_package_for_total',
                'Select a package to include it in the preview total.'
              )}
            </p>
          )}
        </section>
      )}
      {draft.style === 'comparison' && pricing.groups.length > 0 && (
        <p className="text-xs sm:hidden" style={quiet}>
          {text(
            'proposal_comparison_scroll_hint',
            'Swipe or scroll sideways to compare all packages.'
          )}
        </p>
      )}
      <section
        aria-label={text(
          'proposal_optional_for_proposal',
          'Optional for proposal'
        )}
        className="border-t pt-4"
        style={border}
      >
        <div className="flex flex-wrap justify-between items-center gap-3 mb-2">
          <h3 className="font-medium">
            {text('proposal_optional_for_proposal', 'Optional for proposal')}
          </h3>
          {addOption()}
        </div>
        {extras.map((item) => option(item))}
      </section>
      <div
        className="border-t pt-4 flex justify-between flex-wrap gap-3 font-medium"
        style={border}
      >
        <span>{text('proposal_item_subtotal', 'Item subtotal')}</span>
        <span data-cy="proposalItemSubtotal" aria-live="polite">
          {money(pricing.total)}
        </span>
      </div>
      <p className="text-xs" style={quiet}>
        {text(
          'proposal_item_preview_prices',
          'Preview uses entered item prices. Taxes, discounts and quote generation come in later increments.'
        )}
      </p>
    </section>
  );
}
