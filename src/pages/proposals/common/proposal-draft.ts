import { newProposalItem, ProposalItem } from './proposal-item';
import {
  mergeProposalItems,
  newProposalPackageDraft,
  ProposalPackage,
  ProposalPackageDraft,
  ProposalStyle,
} from './proposal-package';

export interface ProposalDraft {
  version: 3;
  items: ProposalItem[];
  editing: ProposalItem;
  editing_package: ProposalPackageDraft | null;
  packages: ProposalPackage[];
  selected: string[];
  selected_package_id: string | null;
  style: ProposalStyle;
}

export function newProposalDraft(): ProposalDraft {
  return {
    version: 3,
    items: [],
    editing: newProposalItem(),
    editing_package: null,
    packages: [],
    selected: [],
    selected_package_id: null,
    style: 'detailed',
  };
}

function isItem(item: unknown): item is ProposalItem {
  if (!item || typeof item !== 'object') return false;
  const value = item as ProposalItem;
  const scope = value.optional_scope;
  return (
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.notes === 'string' &&
    Number.isFinite(value.quantity) &&
    Number.isFinite(value.unit_price) &&
    (value.product_id === null || typeof value.product_id === 'string') &&
    (scope === null ||
      scope?.type === 'proposal' ||
      (scope?.type === 'item' && typeof scope.item_id === 'string'))
  );
}

function isPackage(group: unknown): group is ProposalPackage {
  if (!group || typeof group !== 'object') return false;
  const value = group as ProposalPackage;
  return (
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.notes === 'string' &&
    typeof value.recommended === 'boolean' &&
    Array.isArray(value.item_ids) &&
    value.item_ids.every((id) => typeof id === 'string')
  );
}

function isPackageDraft(draft: unknown): draft is ProposalPackageDraft {
  if (!draft || typeof draft !== 'object') return false;
  const value = draft as ProposalPackageDraft;
  return (
    isPackage(value.group) &&
    Array.isArray(value.items) &&
    value.items.every(isItem) &&
    (value.editing_item === null || isItem(value.editing_item))
  );
}

/** Retain the first item-editor iteration's tab draft when adding packages. */
export function restoreProposalDraft(serialized: string | null): ProposalDraft {
  try {
    const value = JSON.parse(serialized ?? 'null');
    if (
      !value ||
      ![1, 2, 3].includes(value.version) ||
      !Array.isArray(value.items) ||
      !value.items.every(isItem) ||
      !isItem(value.editing) ||
      !Array.isArray(value.selected) ||
      !value.selected.every((id: unknown) => typeof id === 'string')
    )
      return newProposalDraft();

    const base = {
      ...newProposalDraft(),
      items: value.items,
      editing: value.editing,
      selected: value.selected,
    };
    if (value.version === 1) return base;
    if (
      !Array.isArray(value.packages) ||
      !value.packages.every(isPackage) ||
      (value.editing_package !== null &&
        !(value.version === 2
          ? isPackage(value.editing_package)
          : isPackageDraft(value.editing_package))) ||
      !['detailed', 'packages', 'comparison'].includes(value.style)
    )
      return base;
    return {
      ...base,
      packages: value.packages,
      editing_package:
        value.editing_package && value.version === 2
          ? newProposalPackageDraft(value.editing_package)
          : value.editing_package,
      style: value.style,
      selected_package_id: value.packages.some(
        (group: ProposalPackage) => group.id === value.selected_package_id
      )
        ? value.selected_package_id
        : null,
    };
  } catch {
    return newProposalDraft();
  }
}

export function saveProposalPackage(
  draft: ProposalDraft,
  working: ProposalPackageDraft
): ProposalDraft {
  const group = working.group;
  const changes = working.items.filter((item) => {
    const scope = item.optional_scope;
    return scope?.type === 'item'
      ? group.item_ids.includes(scope.item_id)
      : group.item_ids.includes(item.id);
  });
  const groups = draft.packages.some((value) => value.id === group.id)
    ? draft.packages.map((value) => (value.id === group.id ? group : value))
    : [...draft.packages, group];
  return {
    ...draft,
    items: mergeProposalItems(draft.items, changes),
    editing:
      changes.find((item) => item.id === draft.editing.id) ?? draft.editing,
    packages: groups.map((value) =>
      group.recommended && value.id !== group.id
        ? { ...value, recommended: false }
        : value
    ),
    editing_package: null,
  };
}

export function proposalPreviewItems(draft: ProposalDraft) {
  const items = [...draft.items];
  if (draft.editing.title.trim()) {
    const index = items.findIndex((item) => item.id === draft.editing.id);
    if (index >= 0) items[index] = draft.editing;
    else items.push(draft.editing);
  }
  return items;
}

/** Removing an item also removes its attached options and package references. */
export function removeProposalItem(
  draft: ProposalDraft,
  id: string
): ProposalDraft {
  const removedIds = new Set([
    id,
    ...[...draft.items, draft.editing]
      .filter(
        (item) =>
          item.optional_scope?.type === 'item' &&
          item.optional_scope.item_id === id
      )
      .map((item) => item.id),
  ]);
  const cleanPackage = (group: ProposalPackage) => ({
    ...group,
    item_ids: group.item_ids.filter((itemId) => !removedIds.has(itemId)),
  });
  const packages = draft.packages.map(cleanPackage);
  return {
    ...draft,
    items: draft.items.filter((item) => !removedIds.has(item.id)),
    editing:
      removedIds.has(draft.editing.id) ||
      (draft.editing.optional_scope?.type === 'item' &&
        draft.editing.optional_scope.item_id === id)
        ? newProposalItem()
        : draft.editing,
    selected: draft.selected.filter((itemId) => !removedIds.has(itemId)),
    packages,
    editing_package: draft.editing_package
      ? {
          ...draft.editing_package,
          group: cleanPackage(draft.editing_package.group),
          items: draft.editing_package.items.filter(
            (item) => !removedIds.has(item.id)
          ),
          editing_item:
            draft.editing_package.editing_item &&
            !removedIds.has(draft.editing_package.editing_item.id)
              ? draft.editing_package.editing_item
              : null,
        }
      : null,
    selected_package_id: packages.some(
      (group) => group.id === draft.selected_package_id && group.item_ids.length
    )
      ? draft.selected_package_id
      : null,
  };
}

export function removeProposalPackage(
  draft: ProposalDraft,
  id: string
): ProposalDraft {
  return {
    ...draft,
    packages: draft.packages.filter((group) => group.id !== id),
    editing_package:
      draft.editing_package?.group.id === id ? null : draft.editing_package,
    selected_package_id:
      draft.selected_package_id === id ? null : draft.selected_package_id,
  };
}

export function moveProposalPackage(
  draft: ProposalDraft,
  id: string,
  direction: -1 | 1
): ProposalDraft {
  const index = draft.packages.findIndex((group) => group.id === id);
  const destination = index + direction;
  if (index < 0 || destination < 0 || destination >= draft.packages.length)
    return draft;
  const packages = [...draft.packages];
  [packages[index], packages[destination]] = [
    packages[destination],
    packages[index],
  ];
  return { ...draft, packages };
}
