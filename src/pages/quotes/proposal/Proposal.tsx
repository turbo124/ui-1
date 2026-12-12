import { ComponentProps, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext } from 'react-router-dom';
import { v4 } from 'uuid';
import { useColorScheme } from '$app/common/colors';
import { useFormatMoney } from '$app/common/hooks/money/useFormatMoney';
import { useHasPermission } from '$app/common/hooks/permissions/useHasPermission';
import { useEntityAssigned } from '$app/common/hooks/useEntityAssigned';
import {
  ProposalGroup,
  ProposalOption,
  QuoteProposal,
} from '$app/common/interfaces/quote-proposal';
import { Card } from '$app/components/cards';
import {
  Button,
  Checkbox as FormCheckbox,
  InputField,
  SelectField,
} from '$app/components/forms';
import { Spinner } from '$app/components/Spinner';
import {
  duplicateProposalOption,
  newProposal,
  newProposalGroup,
  newProposalOption,
  proposalPackageAmount,
  withProposalItemIds,
} from '../common/proposal';
import { QuoteContext } from '../create/Create';
import { PackagePricing } from './PackagePricing';
import { ProposalPreview } from './ProposalPreview';
import { useProposalPricing } from './useProposalPricing';

function Checkbox(props: ComponentProps<typeof FormCheckbox>) {
  return (
    <div className="flex items-start gap-3">
      <FormCheckbox {...props} label={undefined} />
      <label htmlFor={props.id} className="text-sm">
        {props.label}
      </label>
    </div>
  );
}

export default function Proposal() {
  const [t] = useTranslation();
  const { quote, setQuote, errors, client } = useOutletContext<QuoteContext>();
  const colors = useColorScheme();
  const hasPermission = useHasPermission();
  const assigned = useEntityAssigned();
  const [preview, setPreview] = useState(false);
  const [section, setSection] = useState('layout');
  const [packages, setPackages] = useState<Record<string, string>>({});
  const pricing = useProposalPricing(quote);
  const formatMoney = useFormatMoney();
  const text = (key: string, fallback: string) =>
    t(key, { defaultValue: fallback });
  if (!quote) return <Spinner />;
  const configuration = quote.proposal;
  const money = (amount: number) =>
    formatMoney(amount, client?.country_id, client?.settings.currency_id);
  const packagePrice = (option: ProposalOption) => {
    const amount = proposalPackageAmount(option.item_ids, pricing.data);
    return amount === undefined ? '—' : money(amount);
  };
  const selectedPackage = (group: ProposalGroup) =>
    group.options.some((option) => option.id === packages[group.id])
      ? packages[group.id]
      : group.options[0]?.id;
  const locked = Boolean(
    quote.sync?.dn_completed || ['3', '4'].includes(quote.status_id)
  );
  const canEdit =
    !locked &&
    (quote.id
      ? hasPermission('edit_quote') || assigned(quote)
      : hasPermission('create_quote'));
  const offeredItems = quote.proposal_offer?.line_items ?? quote.line_items;
  const optional = offeredItems.filter((item) => item.is_optional);
  const owners = new Map(
    configuration?.groups.flatMap((group) =>
      group.options.flatMap((option) =>
        option.item_ids.map((id) => [id, option.id] as const)
      )
    )
  );
  const label = (item: (typeof quote.line_items)[number]) =>
    item.product_key ||
    item.notes.replace(/<[^>]*>/g, '') ||
    text('item', 'Item');

  const update = (change: (proposal: QuoteProposal) => QuoteProposal) => {
    if (canEdit)
      setQuote((current) =>
        current?.proposal
          ? { ...current, proposal: change(current.proposal) }
          : current
      );
  };
  const updateGroup = (
    id: string,
    change: (group: ProposalGroup) => ProposalGroup
  ) =>
    update((proposal) => ({
      ...proposal,
      groups: proposal.groups.map((group) =>
        group.id === id ? change(group) : group
      ),
    }));
  const updateOption = (
    groupId: string,
    optionId: string,
    change: (option: ProposalOption) => ProposalOption
  ) =>
    updateGroup(groupId, (group) => ({
      ...group,
      options: group.options.map((option) =>
        option.id === optionId ? change(option) : option
      ),
    }));
  const moveGroup = (index: number, offset: number) =>
    update((proposal) => {
      const groups = [...proposal.groups];
      [groups[index], groups[index + offset]] = [
        groups[index + offset],
        groups[index],
      ];
      return { ...proposal, groups };
    });

  const itemPrice = (id: string | undefined) =>
    id ? pricing.data?.items[id] : undefined;

  if (!configuration)
    return (
      <Card withContainer title={text('proposal', 'Proposal')}>
        <p className="mb-4">
          {text(
            'proposal_start_help',
            'Enter your quote line items normally, then link them to packages here. Keep shared work always included and extras independently selectable.'
          )}
        </p>
        <Button
          disableWithoutIcon
          behavior="button"
          disabled={!canEdit}
          onClick={() =>
            setQuote(
              (current) =>
                current && {
                  ...current,
                  line_items: withProposalItemIds(current.line_items),
                  proposal: newProposal('comparison'),
                }
            )
          }
        >
          {text('proposal_configure', 'Configure proposal')}
        </Button>
      </Card>
    );

  return (
    <div className="space-y-5" data-cy="quoteProposalWorkspace">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-medium">
            {text('proposal', 'Proposal')}
          </h2>
          <p className="text-sm">
            {text(
              'proposal_workspace_help',
              'Build a package from priced line items, and see the customer view alongside it.'
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            disableWithoutIcon
            behavior="button"
            type={preview ? 'secondary' : 'primary'}
            onClick={() => setPreview(false)}
          >
            {text('proposal_edit_and_preview', 'Edit & preview')}
          </Button>
          <Button
            disableWithoutIcon
            behavior="button"
            type={preview ? 'primary' : 'secondary'}
            onClick={() => setPreview(true)}
          >
            {text('proposal_customer_preview', 'Customer preview')}
          </Button>
        </div>
      </div>
      {locked && (
        <p role="status">
          {text(
            'proposal_locked',
            'This proposal has been signed or approved. Clone it to create a new offer.'
          )}
        </p>
      )}
      {errors && (
        <div role="alert" className="text-sm text-red-700">
          {Object.entries(errors.errors)
            .filter(
              ([key]) => key.startsWith('proposal') || key === 'line_items'
            )
            .map(([key, messages]) => (
              <p key={key}>{messages.join(' ')}</p>
            ))}
        </div>
      )}
      {pricing.isError && (
        <p role="alert">
          {text(
            'proposal_pricing_error',
            'Prices could not be updated. Check the line items and try again.'
          )}{' '}
          <Button
            disableWithoutIcon
            behavior="button"
            type="secondary"
            onClick={() => pricing.refetch()}
          >
            {text('retry', 'Retry')}
          </Button>
        </p>
      )}
      <div
        className={
          preview
            ? 'grid grid-cols-1'
            : 'grid grid-cols-1 lg:grid-cols-[minmax(340px,0.85fr)_minmax(0,1.15fr)] gap-5 items-start'
        }
      >
        <div
          hidden={preview}
          className="space-y-5 min-w-0"
          data-cy="proposalEditor"
        >
          <Card withContainer padding="small">
            <SelectField
              id="proposal-edit-section"
              label={text('proposal_edit_section', 'Edit section')}
              value={section}
              dismissable={false}
              onValueChange={setSection}
            >
              <option value="layout">
                {text('proposal_page_content', 'Page content & layout')}
              </option>
              <option value="required">
                {text('proposal_always_included', 'Always included')}
              </option>
              {configuration.groups.map((group) => (
                <option key={group.id} value={`group:${group.id}`}>
                  {group.title}
                </option>
              ))}
              <option value="extras">
                {text('proposal_optional_additions', 'Independent additions')}
              </option>
            </SelectField>
            <div className="mt-3">
              <Button
                disableWithoutIcon
                behavior="button"
                type="secondary"
                disabled={!canEdit || configuration.groups.length >= 10}
                onClick={() => {
                  const group = newProposalGroup(
                    text('proposal_service_packages', 'Service packages')
                  );
                  group.presentation =
                    configuration.layout === 'classic'
                      ? 'list'
                      : configuration.layout;
                  const option = newProposalOption(
                    text('proposal_package', 'Package')
                  );
                  group.options = [option];
                  update((current) => ({
                    ...current,
                    groups: [...current.groups, group],
                  }));
                  setSection(`group:${group.id}`);
                  setPackages((current) => ({
                    ...current,
                    [group.id]: option.id,
                  }));
                }}
              >
                {text('proposal_add_group', 'Add option group')}
              </Button>
            </div>
          </Card>
          {section === 'layout' && (
            <Card
              withContainer
              title={text('proposal_page_content', 'Page content & layout')}
            >
              <fieldset
                disabled={!canEdit}
                className="grid grid-cols-1 md:grid-cols-2 gap-4"
              >
                <SelectField
                  label={text('proposal_layout', 'Proposal layout')}
                  value={configuration.layout}
                  dismissable={false}
                  onValueChange={(value) =>
                    update((proposal) => ({
                      ...proposal,
                      layout: value as QuoteProposal['layout'],
                      groups: proposal.groups.map((group) => ({
                        ...group,
                        presentation:
                          value === 'classic'
                            ? 'list'
                            : (value as 'comparison' | 'cards'),
                      })),
                    }))
                  }
                >
                  <option value="comparison">
                    {text('proposal_comparison', 'Package comparison')}
                  </option>
                  <option value="classic">
                    {text('proposal_classic', 'Classic quote')}
                  </option>
                  <option value="cards">
                    {text('proposal_cards', 'Package cards')}
                  </option>
                </SelectField>
                <InputField
                  id="proposal-title"
                  label={text('title', 'Title')}
                  value={configuration.title}
                  debounceTimeout={0}
                  onValueChange={(title) =>
                    update((proposal) => ({ ...proposal, title }))
                  }
                />
                <div className="md:col-span-2">
                  <InputField
                    id="proposal-introduction"
                    label={text('proposal_introduction', 'Introduction')}
                    element="textarea"
                    textareaRows={2}
                    value={configuration.introduction}
                    debounceTimeout={0}
                    onValueChange={(introduction) =>
                      update((proposal) => ({ ...proposal, introduction }))
                    }
                  />
                </div>
              </fieldset>
            </Card>
          )}
          {section === 'required' && (
            <>
              <Card
                withContainer
                title={text(
                  'proposal_always_included',
                  'Included in every project'
                )}
              >
                <ul className="space-y-2">
                  {offeredItems
                    .filter((item) => !item.is_optional)
                    .map((item, index) => (
                      <li
                        key={item.quote_item_id || index}
                        className="flex justify-between gap-3"
                      >
                        <span>
                          {label(item)}{' '}
                          <span className="block text-sm">
                            {item.quantity} ×{' '}
                            {itemPrice(item.quote_item_id)?.unit_price ?? '—'}
                          </span>
                        </span>
                        <strong>
                          {itemPrice(item.quote_item_id)?.formatted ?? '—'}
                        </strong>
                      </li>
                    ))}
                </ul>
                <p className="text-sm mt-3">
                  {text(
                    'proposal_edit_financials',
                    'Edit quantities, prices, taxes and optional status in the quote’s line-item editor.'
                  )}
                </p>
              </Card>
            </>
          )}
          {configuration.groups.map(
            (group, groupIndex) =>
              section === `group:${group.id}` && (
                <Card
                  key={group.id}
                  withContainer
                  title={group.title}
                  style={{ borderColor: colors.$24 }}
                >
                  <div
                    className="mb-4 flex flex-wrap gap-2"
                    role="group"
                    aria-label={text('proposal_edit_package', 'Edit package')}
                  >
                    {group.options.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        aria-label={`${text('edit', 'Edit')} ${option.title}`}
                        aria-pressed={option.id === selectedPackage(group)}
                        onClick={() =>
                          setPackages((current) => ({
                            ...current,
                            [group.id]: option.id,
                          }))
                        }
                        className="rounded border px-3 py-2 text-left text-sm"
                        style={{
                          borderColor:
                            option.id === selectedPackage(group)
                              ? colors.$3
                              : colors.$24,
                        }}
                      >
                        <span className="block">{option.title}</span>
                        <strong>{packagePrice(option)}</strong>
                      </button>
                    ))}
                  </div>
                  <fieldset disabled={!canEdit} className="space-y-5">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        disableWithoutIcon
                        behavior="button"
                        type="secondary"
                        disabled={!canEdit || groupIndex === 0}
                        onClick={() => moveGroup(groupIndex, -1)}
                      >
                        ↑ {text('move_up', 'Move up')}
                      </Button>
                      <Button
                        disableWithoutIcon
                        behavior="button"
                        type="secondary"
                        disabled={
                          !canEdit ||
                          groupIndex === configuration.groups.length - 1
                        }
                        onClick={() => moveGroup(groupIndex, 1)}
                      >
                        ↓ {text('move_down', 'Move down')}
                      </Button>
                      <Button
                        disableWithoutIcon
                        behavior="button"
                        type="secondary"
                        onClick={() => {
                          update((proposal) => ({
                            ...proposal,
                            groups: proposal.groups.filter(
                              (value) => value.id !== group.id
                            ),
                          }));
                          setSection('layout');
                        }}
                      >
                        {text('proposal_remove_group', 'Remove group')}
                      </Button>
                    </div>
                    <details>
                      <summary className="font-medium">
                        {text(
                          'proposal_group_settings',
                          'Selection rules & group settings'
                        )}
                      </summary>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <InputField
                          id={`proposal-group-title-${group.id}`}
                          label={text('proposal_group_name', 'Group name')}
                          value={group.title}
                          debounceTimeout={0}
                          onValueChange={(title) =>
                            updateGroup(group.id, (current) => ({
                              ...current,
                              title,
                            }))
                          }
                        />
                        <InputField
                          label={text('description', 'Description')}
                          value={group.description}
                          debounceTimeout={0}
                          onValueChange={(description) =>
                            updateGroup(group.id, (current) => ({
                              ...current,
                              description,
                            }))
                          }
                        />
                        <SelectField
                          label={text(
                            'proposal_selection',
                            'Customer selection'
                          )}
                          value={group.selection}
                          dismissable={false}
                          onValueChange={(value) =>
                            updateGroup(group.id, (current) => ({
                              ...current,
                              selection: value as 'single' | 'multiple',
                              max_selections: null,
                              default_option_ids:
                                value === 'single'
                                  ? current.default_option_ids.slice(0, 1)
                                  : current.default_option_ids,
                            }))
                          }
                        >
                          <option value="single">
                            {text('proposal_choose_one', 'Choose one')}
                          </option>
                          <option value="multiple">
                            {text('proposal_choose_any', 'Choose any')}
                          </option>
                        </SelectField>
                        <SelectField
                          label={text(
                            'proposal_presentation',
                            'Display this group as'
                          )}
                          value={group.presentation}
                          dismissable={false}
                          onValueChange={(value) =>
                            updateGroup(group.id, (current) => ({
                              ...current,
                              presentation:
                                value as ProposalGroup['presentation'],
                            }))
                          }
                        >
                          <option value="comparison">
                            {text('proposal_comparison', 'Comparison')}
                          </option>
                          <option value="cards">
                            {text('proposal_cards', 'Cards')}
                          </option>
                          <option value="list">
                            {text('proposal_list', 'Item list')}
                          </option>
                        </SelectField>
                        <Checkbox
                          id={`required-${group.id}`}
                          label={text(
                            'proposal_require_choice',
                            'A choice is required'
                          )}
                          checked={group.required}
                          onValueChange={(_, value) =>
                            updateGroup(group.id, (current) => ({
                              ...current,
                              required: Boolean(value),
                            }))
                          }
                        />
                        {group.selection === 'multiple' && (
                          <InputField
                            label={text(
                              'proposal_maximum',
                              'Maximum choices (blank for all)'
                            )}
                            type="number"
                            min="1"
                            value={group.max_selections ?? ''}
                            debounceTimeout={0}
                            onValueChange={(value) =>
                              updateGroup(group.id, (current) => ({
                                ...current,
                                max_selections: value ? Number(value) : null,
                              }))
                            }
                          />
                        )}
                      </div>
                    </details>
                    <div className="space-y-4">
                      {group.options
                        .filter(
                          (option) => option.id === selectedPackage(group)
                        )
                        .map((option) => (
                          <section
                            key={option.id}
                            data-cy="proposalPackage"
                            className="border rounded-lg p-4 space-y-4 min-w-0"
                            style={{ borderColor: colors.$24 }}
                          >
                            <InputField
                              id={`proposal-option-title-${option.id}`}
                              label={text(
                                'proposal_package_name',
                                'Package name'
                              )}
                              value={option.title}
                              debounceTimeout={0}
                              onValueChange={(title) =>
                                updateOption(
                                  group.id,
                                  option.id,
                                  (current) => ({
                                    ...current,
                                    title,
                                  })
                                )
                              }
                            />
                            <InputField
                              label={text('description', 'Description')}
                              element="textarea"
                              textareaRows={2}
                              value={option.description}
                              debounceTimeout={0}
                              onValueChange={(description) =>
                                updateOption(
                                  group.id,
                                  option.id,
                                  (current) => ({
                                    ...current,
                                    description,
                                  })
                                )
                              }
                            />
                            <PackagePricing
                              quote={quote}
                              groupId={group.id}
                              option={option}
                              pricing={pricing.data}
                              updating={pricing.isFetching}
                              canEdit={canEdit}
                              money={money}
                              onChange={(change) => {
                                if (canEdit)
                                  setQuote((current) =>
                                    current ? change(current) : current
                                  );
                              }}
                            />
                            <Checkbox
                              id={`default-${option.id}`}
                              label={text(
                                'proposal_preselected',
                                'Selected initially'
                              )}
                              checked={group.default_option_ids.includes(
                                option.id
                              )}
                              onValueChange={(_, checked) =>
                                updateGroup(group.id, (current) => ({
                                  ...current,
                                  default_option_ids: checked
                                    ? current.selection === 'single'
                                      ? [option.id]
                                      : [
                                          ...current.default_option_ids,
                                          option.id,
                                        ]
                                    : current.default_option_ids.filter(
                                        (id) => id !== option.id
                                      ),
                                }))
                              }
                            />
                            <Checkbox
                              id={`recommended-${option.id}`}
                              label={text(
                                'proposal_recommended',
                                'Recommended'
                              )}
                              checked={
                                group.recommended_option_id === option.id
                              }
                              onValueChange={(_, checked) =>
                                updateGroup(group.id, (current) => ({
                                  ...current,
                                  recommended_option_id: checked
                                    ? option.id
                                    : null,
                                }))
                              }
                            />
                            <div className="flex flex-wrap gap-2">
                              <Button
                                disableWithoutIcon
                                behavior="button"
                                type="secondary"
                                disabled={
                                  !canEdit || group.options.length >= 10
                                }
                                onClick={() => {
                                  const copy = duplicateProposalOption(
                                    quote,
                                    group.id,
                                    option.id
                                  );
                                  const added = copy
                                    .proposal!.groups.find(
                                      (value) => value.id === group.id
                                    )!
                                    .options.at(-1)!;
                                  setQuote(copy);
                                  setPackages((current) => ({
                                    ...current,
                                    [group.id]: added.id,
                                  }));
                                }}
                              >
                                {text('duplicate', 'Duplicate')}
                              </Button>
                              <Button
                                disableWithoutIcon
                                behavior="button"
                                type="secondary"
                                onClick={() =>
                                  updateGroup(group.id, (current) => ({
                                    ...current,
                                    options: current.options.filter(
                                      (value) => value.id !== option.id
                                    ),
                                    default_option_ids:
                                      current.default_option_ids.filter(
                                        (id) => id !== option.id
                                      ),
                                    recommended_option_id:
                                      current.recommended_option_id ===
                                      option.id
                                        ? null
                                        : current.recommended_option_id,
                                    max_selections: null,
                                  }))
                                }
                              >
                                {text('remove', 'Remove')}
                              </Button>
                            </div>
                          </section>
                        ))}
                    </div>
                    <Button
                      disableWithoutIcon
                      behavior="button"
                      type="secondary"
                      disabled={!canEdit || group.options.length >= 10}
                      onClick={() => {
                        const option = newProposalOption(
                          `${text('proposal_package', 'Package')} ${group.options.length + 1}`
                        );
                        updateGroup(group.id, (current) => ({
                          ...current,
                          options: [...current.options, option],
                        }));
                        setPackages((current) => ({
                          ...current,
                          [group.id]: option.id,
                        }));
                      }}
                    >
                      {text('proposal_add_package', 'Add package')}
                    </Button>
                    <details>
                      <summary className="font-medium">
                        {text(
                          'proposal_comparison_features',
                          'Comparison features'
                        )}{' '}
                        ({group.features.length})
                      </summary>
                      <section className="space-y-3">
                        <h3 className="font-medium">
                          {text(
                            'proposal_comparison_features',
                            'Comparison features'
                          )}
                        </h3>
                        {group.features.length > 0 && (
                          <div className="overflow-x-auto">
                            <table className="w-full">
                              <thead>
                                <tr>
                                  <th className="p-2 text-left">
                                    {text('feature', 'Feature')}
                                  </th>
                                  {group.options.map((option) => (
                                    <th
                                      key={option.id}
                                      className="p-2 text-left"
                                    >
                                      {option.title}
                                    </th>
                                  ))}
                                  <th />
                                </tr>
                              </thead>
                              <tbody>
                                {group.features.map((feature) => (
                                  <tr key={feature.id}>
                                    <td className="p-2 min-w-40">
                                      <InputField
                                        value={feature.label}
                                        debounceTimeout={0}
                                        onValueChange={(label) =>
                                          updateGroup(group.id, (current) => ({
                                            ...current,
                                            features: current.features.map(
                                              (value) =>
                                                value.id === feature.id
                                                  ? { ...value, label }
                                                  : value
                                            ),
                                          }))
                                        }
                                      />
                                    </td>
                                    {group.options.map((option) => {
                                      const value =
                                        option.features[feature.id] ?? false;
                                      return (
                                        <td
                                          key={option.id}
                                          className="p-2 min-w-40"
                                        >
                                          <SelectField
                                            value={
                                              typeof value === 'boolean'
                                                ? String(value)
                                                : 'custom'
                                            }
                                            dismissable={false}
                                            onValueChange={(next) =>
                                              updateOption(
                                                group.id,
                                                option.id,
                                                (current) => ({
                                                  ...current,
                                                  features: {
                                                    ...current.features,
                                                    [feature.id]:
                                                      next === 'true'
                                                        ? true
                                                        : next === 'false'
                                                          ? false
                                                          : '',
                                                  },
                                                })
                                              )
                                            }
                                          >
                                            <option value="true">
                                              {text('included', 'Included')}
                                            </option>
                                            <option value="false">
                                              {text(
                                                'not_included',
                                                'Not included'
                                              )}
                                            </option>
                                            <option value="custom">
                                              {text('custom', 'Custom value')}
                                            </option>
                                          </SelectField>
                                          {typeof value !== 'boolean' && (
                                            <InputField
                                              value={value}
                                              debounceTimeout={0}
                                              onValueChange={(next) =>
                                                updateOption(
                                                  group.id,
                                                  option.id,
                                                  (current) => ({
                                                    ...current,
                                                    features: {
                                                      ...current.features,
                                                      [feature.id]: next,
                                                    },
                                                  })
                                                )
                                              }
                                            />
                                          )}
                                        </td>
                                      );
                                    })}
                                    <td className="p-2">
                                      <Button
                                        disableWithoutIcon
                                        behavior="button"
                                        type="secondary"
                                        onClick={() =>
                                          updateGroup(group.id, (current) => ({
                                            ...current,
                                            features: current.features.filter(
                                              (value) => value.id !== feature.id
                                            ),
                                            options: current.options.map(
                                              (option) => ({
                                                ...option,
                                                features: Object.fromEntries(
                                                  Object.entries(
                                                    option.features
                                                  ).filter(
                                                    ([id]) => id !== feature.id
                                                  )
                                                ),
                                              })
                                            ),
                                          }))
                                        }
                                      >
                                        {text('remove', 'Remove')}
                                      </Button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                        <Button
                          disableWithoutIcon
                          behavior="button"
                          type="secondary"
                          disabled={!canEdit || group.features.length >= 30}
                          onClick={() =>
                            updateGroup(group.id, (current) => ({
                              ...current,
                              features: [
                                ...current.features,
                                {
                                  id: v4(),
                                  label: text(
                                    'proposal_new_feature',
                                    'New feature'
                                  ),
                                },
                              ],
                            }))
                          }
                        >
                          {text('proposal_add_feature', 'Add feature')}
                        </Button>
                      </section>{' '}
                    </details>
                  </fieldset>
                </Card>
              )
          )}

          {section === 'extras' && (
            <>
              <Card
                withContainer
                title={text(
                  'proposal_optional_additions',
                  'Independent optional additions'
                )}
              >
                <ul className="space-y-2">
                  {optional
                    .filter((item) => !owners.has(item.quote_item_id!))
                    .map((item) => (
                      <li
                        key={item.quote_item_id}
                        className="flex justify-between gap-3"
                      >
                        <span>
                          {label(item)}{' '}
                          <span className="block text-sm">
                            {item.quantity} ×{' '}
                            {itemPrice(item.quote_item_id)?.unit_price ?? '—'}
                          </span>
                        </span>
                        <strong>
                          {itemPrice(item.quote_item_id)?.formatted ?? '—'}
                        </strong>
                      </li>
                    ))}
                </ul>
                <p className="text-sm mt-3">
                  {text(
                    'proposal_unassigned_help',
                    'Optional items outside packages remain independently selectable. Removing a package returns its items here.'
                  )}
                </p>
              </Card>
            </>
          )}
        </div>
        <aside
          className="min-w-0 lg:sticky lg:top-4"
          aria-label={text('proposal_live_preview', 'Live proposal preview')}
          data-cy="proposalPreviewWindow"
        >
          <Card
            withContainer
            title={text('proposal_live_preview', 'Live customer preview')}
          >
            <div
              className="max-h-[calc(100vh-14rem)] overflow-y-auto overscroll-contain"
              data-cy="proposalPreviewScroll"
            >
              <ProposalPreview
                quote={
                  quote.proposal_offer
                    ? {
                        ...quote,
                        line_items: quote.proposal_offer.line_items,
                        partial: quote.proposal_offer.partial,
                      }
                    : quote
                }
                readOnly={locked}
              />
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
