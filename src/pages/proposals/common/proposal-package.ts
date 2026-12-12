import { v4 } from 'uuid';
import { ProposalItem } from './proposal-item';

export type ProposalStyle = 'detailed' | 'packages' | 'comparison';

/** A proposal-specific grouping of priced item instances. */
export interface ProposalPackage {
  id: string;
  title: string;
  notes: string;
  item_ids: string[];
  recommended: boolean;
}

/** Package edits stay isolated until the whole package is saved. */
export interface ProposalPackageDraft {
  group: ProposalPackage;
  items: ProposalItem[];
  editing_item: ProposalItem | null;
}

export function newProposalPackage(): ProposalPackage {
  return { id: v4(), title: '', notes: '', item_ids: [], recommended: false };
}

export function newProposalPackageDraft(
  group = newProposalPackage()
): ProposalPackageDraft {
  return { group: structuredClone(group), items: [], editing_item: null };
}

/** Copy item instances and their attached options, retaining catalog references. */
export function cloneProposalPackage(
  group: ProposalPackage,
  items: ProposalItem[],
  title: string
): ProposalPackageDraft {
  const members = proposalPackageItems(group, items);
  const ids = new Map(members.map((item) => [item.id, v4()]));
  const copies = members.map((item) => ({
    ...structuredClone(item),
    id: ids.get(item.id)!,
    comparison_key: item.comparison_key ?? item.id,
  }));
  const options = items.flatMap((item) => {
    const scope = item.optional_scope;
    if (scope?.type !== 'item') return [];
    const parentId = ids.get(scope.item_id);
    return parentId
      ? [
          {
            ...structuredClone(item),
            id: v4(),
            optional_scope: { type: 'item' as const, item_id: parentId },
          },
        ]
      : [];
  });
  return {
    group: {
      ...newProposalPackage(),
      title,
      notes: group.notes,
      item_ids: copies.map((item) => item.id),
    },
    items: [...copies, ...options],
    editing_item: null,
  };
}

export function proposalComparisonRows(
  groups: { id: string; items: ProposalItem[] }[]
) {
  const rows = new Map<
    string,
    { id: string; item: ProposalItem; members: Record<string, ProposalItem> }
  >();
  for (const group of groups) {
    const occurrences = new Map<string, number>();
    for (const item of group.items) {
      const origin = item.comparison_key ?? item.id;
      const occurrence = (occurrences.get(origin) ?? 0) + 1;
      occurrences.set(origin, occurrence);
      const key = occurrence === 1 ? origin : `${origin}#${occurrence}`;
      let row = rows.get(key);
      if (!row) {
        row = { id: key, item, members: {} };
        rows.set(key, row);
      }
      row.members[group.id] = item;
    }
  }
  return [...rows.values()];
}

export function mergeProposalItems(
  items: ProposalItem[],
  changes: ProposalItem[]
) {
  const merged = new Map(items.map((item) => [item.id, item]));
  for (const item of changes) merged.set(item.id, item);
  return [...merged.values()];
}

export function addPackageDraftItem(
  draft: ProposalPackageDraft,
  item: ProposalItem
): ProposalPackageDraft {
  return {
    ...draft,
    group: {
      ...draft.group,
      item_ids: [...new Set([...draft.group.item_ids, item.id])],
    },
    items: mergeProposalItems(draft.items, [item]),
    editing_item: null,
  };
}

export function removePackageDraftItem(
  draft: ProposalPackageDraft,
  id: string
): ProposalPackageDraft {
  return {
    ...draft,
    group: {
      ...draft.group,
      item_ids: draft.group.item_ids.filter((value) => value !== id),
    },
    items: draft.items.filter(
      (item) =>
        item.id !== id &&
        !(
          item.optional_scope?.type === 'item' &&
          item.optional_scope.item_id === id
        )
    ),
    editing_item: draft.editing_item?.id === id ? null : draft.editing_item,
  };
}

export function proposalPackageItems(
  group: ProposalPackage,
  items: ProposalItem[]
) {
  return [...new Set(group.item_ids)]
    .map((id) => items.find((item) => item.id === id))
    .filter((item): item is ProposalItem =>
      Boolean(item && !item.optional_scope)
    );
}

export function proposalItemAmount(item: ProposalItem) {
  return item.quantity * item.unit_price;
}

export function proposalPricing(
  items: ProposalItem[],
  packages: ProposalPackage[],
  selectedPackageId: string | null,
  selectedOptions: string[]
) {
  const groups = packages.map((group) => {
    const members = proposalPackageItems(group, items);
    return {
      ...group,
      items: members,
      amount: members.reduce((sum, item) => sum + proposalItemAmount(item), 0),
    };
  });
  const groupedIds = new Set(
    groups.flatMap((group) => group.items.map((i) => i.id))
  );
  const shared = items.filter(
    (item) => !item.optional_scope && !groupedIds.has(item.id)
  );
  const chosen = groups.find((group) => group.id === selectedPackageId);
  const activeItems = [...shared, ...(chosen?.items ?? [])];
  const activeIds = new Set(activeItems.map((item) => item.id));
  const options = items.filter((item) => {
    const scope = item.optional_scope;
    return (
      scope &&
      selectedOptions.includes(item.id) &&
      (scope.type === 'proposal' || activeIds.has(scope.item_id))
    );
  });
  return {
    groups,
    shared,
    activeIds,
    total: [...activeItems, ...options].reduce(
      (sum, item) => sum + proposalItemAmount(item),
      0
    ),
  };
}
