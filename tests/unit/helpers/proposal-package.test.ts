import { describe, expect, it } from 'vitest';
import {
  moveProposalPackage,
  newProposalDraft,
  proposalPreviewItems,
  removeProposalItem,
  removeProposalPackage,
  restoreProposalDraft,
  saveProposalPackage,
} from '$app/pages/proposals/common/proposal-draft';
import { newProposalItem } from '$app/pages/proposals/common/proposal-item';
import {
  addPackageDraftItem,
  cloneProposalPackage,
  newProposalPackage,
  newProposalPackageDraft,
  proposalComparisonRows,
  proposalPricing,
  removePackageDraftItem,
} from '$app/pages/proposals/common/proposal-package';

const item = (title: string, unit_price: number, quantity = 1) => ({
  ...newProposalItem(),
  title,
  unit_price,
  quantity,
});
const discovery = item('Discovery', 50);
const design = item('Design', 90, 2);
const seo = item('SEO', 30);
const training = {
  ...item('Training', 15),
  optional_scope: { type: 'item' as const, item_id: design.id },
};
const support = {
  ...item('Support', 20),
  optional_scope: { type: 'proposal' as const },
};
const essential = {
  ...newProposalPackage(),
  title: 'Essential',
  item_ids: [design.id],
};
const complete = {
  ...newProposalPackage(),
  title: 'Complete',
  item_ids: [design.id, seo.id],
};
const items = [discovery, design, seo, training, support];

describe('proposal package pricing', () => {
  it('adds mandatory items, one chosen package and eligible options exactly once', () => {
    const pricing = proposalPricing(items, [essential, complete], complete.id, [
      training.id,
      support.id,
    ]);
    expect(pricing.shared.map((item) => item.id)).toEqual([discovery.id]);
    expect(pricing.groups.map((group) => group.amount)).toEqual([180, 210]);
    expect(pricing.total).toBe(50 + 210 + 15 + 20);
    expect(
      proposalPricing(items, [essential, complete], essential.id, [
        training.id,
        support.id,
      ]).total
    ).toBe(50 + 180 + 15 + 20);
  });

  it('ignores stored options for inactive parents and restores them when their package is selected', () => {
    const seoOnly = {
      ...newProposalPackage(),
      title: 'SEO only',
      item_ids: [seo.id],
    };
    const packages = [essential, seoOnly];
    expect(
      proposalPricing(items, packages, seoOnly.id, [training.id, support.id])
        .total
    ).toBe(100);
    expect(
      proposalPricing(items, packages, null, [training.id, support.id]).total
    ).toBe(70);
    expect(
      proposalPricing(items, packages, essential.id, [training.id, support.id])
        .total
    ).toBe(265);
  });

  it('uses item instances, deduplicates membership and excludes optional or missing members', () => {
    const second = { ...design, id: 'another-design-instance', quantity: 1 };
    const group = {
      ...essential,
      item_ids: [design.id, design.id, second.id, training.id, 'missing'],
    };
    const pricing = proposalPricing(
      [design, second, training],
      [group],
      group.id,
      []
    );
    expect(pricing.groups[0].items.map((item) => item.id)).toEqual([
      design.id,
      second.id,
    ]);
    expect(pricing.total).toBe(270);
  });
});

describe('proposal draft transitions', () => {
  const draft = () => ({
    ...newProposalDraft(),
    items,
    packages: [essential, complete],
    selected_package_id: complete.id,
    selected: [training.id, support.id],
  });

  it('removes a selected option from pricing and selection without changing its parent', () => {
    const before = draft();
    const after = removeProposalItem(before, training.id);
    expect(after.items.map((item) => item.id)).toContain(design.id);
    expect(after.items.map((item) => item.id)).not.toContain(training.id);
    expect(after.selected).toEqual([support.id]);
    expect(
      proposalPricing(
        after.items,
        after.packages,
        after.selected_package_id,
        after.selected
      ).total
    ).toBe(280);
    expect(before.items).toContain(training);
  });

  it('cleans attached options, package membership and an unfinished child editor when removing a parent', () => {
    const before = {
      ...draft(),
      editing: newProposalItem({ type: 'item', item_id: design.id }),
    };
    const after = removeProposalItem(before, design.id);
    expect(after.items.map((item) => item.id)).toEqual([
      discovery.id,
      seo.id,
      support.id,
    ]);
    expect(after.packages.map((group) => group.item_ids)).toEqual([
      [],
      [seo.id],
    ]);
    expect(after.editing.optional_scope).toBeNull();
    expect(after.selected).toEqual([support.id]);
    expect(after.selected_package_id).toBe(complete.id);
    expect(removeProposalItem(after, seo.id).selected_package_id).toBeNull();
  });

  it('removes package grouping while retaining products and clears only that package selection', () => {
    const before = draft();
    const after = removeProposalPackage(before, complete.id);
    expect(after.items).toEqual(before.items);
    expect(after.packages).toEqual([essential]);
    expect(after.selected_package_id).toBeNull();
    expect(before.packages).toHaveLength(2);
  });

  it('removes saved attached options even when an unsaved edit has moved one to the whole proposal', () => {
    const before = {
      ...draft(),
      editing: { ...training, optional_scope: { type: 'proposal' as const } },
    };
    const after = removeProposalItem(before, design.id);
    expect(after.items.some((item) => item.id === training.id)).toBe(false);
    expect(after.selected).not.toContain(training.id);
    expect(after.editing.id).not.toBe(training.id);
  });

  it('migrates an existing tab draft and restores package configuration and selections', () => {
    const legacy = {
      version: 1,
      items,
      editing: design,
      selected: [training.id],
    };
    const migrated = restoreProposalDraft(JSON.stringify(legacy));
    expect(migrated).toMatchObject({
      version: 3,
      items,
      editing: design,
      selected: [training.id],
      packages: [],
      style: 'detailed',
    });
    const configured = {
      ...draft(),
      style: 'comparison' as const,
      editing_package: newProposalPackageDraft(complete),
    };
    expect(restoreProposalDraft(JSON.stringify(configured))).toEqual(
      configured
    );
    expect(restoreProposalDraft('{broken').items).toEqual([]);
    expect(
      restoreProposalDraft(
        JSON.stringify({ ...configured, version: 2, editing_package: complete })
      )
    ).toEqual(configured);
  });

  it('previews edits to an existing item without duplicating or altering saved contents', () => {
    const before = { ...draft(), editing: { ...design, unit_price: 100 } };
    const preview = proposalPreviewItems(before);
    expect(preview).toHaveLength(items.length);
    expect(
      proposalPricing(preview, before.packages, complete.id, []).total
    ).toBe(280);
    expect(before.items.find((item) => item.id === design.id)?.unit_price).toBe(
      90
    );
  });
});

describe('package editor transactions', () => {
  it('stages items without changing the proposal and saves the package and its contents together', () => {
    const unfinished = item('Unfinished item', 5);
    const before = { ...newProposalDraft(), editing: unfinished };
    const working = addPackageDraftItem(
      newProposalPackageDraft({ ...newProposalPackage(), title: 'Launch' }),
      design
    );
    expect(before.items).toEqual([]);
    const after = saveProposalPackage(before, working);
    expect(after.items).toEqual([design]);
    expect(after.packages[0].item_ids).toEqual([design.id]);
    expect(after.editing).toEqual(unfinished);
    expect(after.editing_package).toBeNull();
  });

  it('keeps edits to existing item prices isolated until the package is saved', () => {
    const before = {
      ...newProposalDraft(),
      items: [design],
      packages: [essential],
    };
    const changed = { ...design, unit_price: 100 };
    const working = addPackageDraftItem(
      newProposalPackageDraft(essential),
      changed
    );
    expect(before.items[0].unit_price).toBe(90);
    const after = saveProposalPackage(before, working);
    expect(after.items[0].unit_price).toBe(100);
    expect(
      proposalPricing(after.items, after.packages, essential.id, []).total
    ).toBe(200);
    expect(before.items[0].unit_price).toBe(90);
  });

  it('does not commit removed staged items or an edit to an item removed from the package', () => {
    const before = {
      ...newProposalDraft(),
      items: [design],
      packages: [essential],
    };
    let working = addPackageDraftItem(newProposalPackageDraft(essential), {
      ...design,
      unit_price: 100,
    });
    working = addPackageDraftItem(working, seo);
    working = removePackageDraftItem(working, design.id);
    const after = saveProposalPackage(before, working);
    expect(after.items.find((item) => item.id === design.id)?.unit_price).toBe(
      90
    );
    expect(after.packages[0].item_ids).toEqual([seo.id]);
    expect(before.items).toEqual([design]);
  });

  it('restores a package window with staged and unfinished item edits after a tab reload', () => {
    const working = {
      ...addPackageDraftItem(newProposalPackageDraft(complete), design),
      editing_item: seo,
    };
    const before = { ...newProposalDraft(), editing_package: working };
    expect(restoreProposalDraft(JSON.stringify(before))).toEqual(before);
  });
});

describe('package ordering', () => {
  const search = {
    ...newProposalPackage(),
    title: 'Search',
    item_ids: [seo.id],
  };
  const draft = () => ({
    ...newProposalDraft(),
    items,
    packages: [essential, { ...complete, recommended: true }, search],
    selected_package_id: complete.id,
    selected: [training.id, support.id],
  });

  it('moves a package earlier or later without changing contents, pricing or selections', () => {
    const before = draft();
    const after = moveProposalPackage(before, complete.id, -1);
    expect(after.packages.map((group) => group.id)).toEqual([
      complete.id,
      essential.id,
      search.id,
    ]);
    expect(before.packages.map((group) => group.id)).toEqual([
      essential.id,
      complete.id,
      search.id,
    ]);
    expect(after.packages[0]).toBe(before.packages[1]);
    expect(after.items).toBe(before.items);
    expect(after.selected).toBe(before.selected);
    expect(after.selected_package_id).toBe(complete.id);
    expect(after.packages[0].recommended).toBe(true);
    expect(
      proposalPricing(
        after.items,
        after.packages,
        after.selected_package_id,
        after.selected
      ).total
    ).toBe(295);
    expect(moveProposalPackage(after, complete.id, 1).packages).toEqual(
      before.packages
    );
  });

  it('keeps boundary, missing and empty moves unchanged', () => {
    const before = draft();
    expect(moveProposalPackage(before, essential.id, -1)).toBe(before);
    expect(moveProposalPackage(before, search.id, 1)).toBe(before);
    expect(moveProposalPackage(before, 'missing', -1)).toBe(before);
    const empty = newProposalDraft();
    expect(moveProposalPackage(empty, essential.id, 1)).toBe(empty);
    const single = { ...empty, packages: [essential] };
    expect(moveProposalPackage(single, essential.id, -1)).toBe(single);
    expect(moveProposalPackage(single, essential.id, 1)).toBe(single);
  });

  it('retains ordering after editing a package and restoring the tab draft', () => {
    const moved = moveProposalPackage(draft(), complete.id, -1);
    const working = newProposalPackageDraft({
      ...moved.packages[0],
      notes: 'Updated scope',
    });
    const saved = saveProposalPackage(moved, working);
    expect(saved.packages.map((group) => group.id)).toEqual([
      complete.id,
      essential.id,
      search.id,
    ]);
    const restored = restoreProposalDraft(JSON.stringify(saved));
    expect(restored.packages).toEqual(saved.packages);
    expect(restored.selected_package_id).toBe(complete.id);
  });
});

describe('cloning proposal packages', () => {
  it('copies contents and attached options into independent item instances without copying global charges', () => {
    const source = { ...complete, notes: 'Package scope', recommended: true };
    const catalogItem = {
      ...design,
      product_id: 'catalog-design',
      product_key: 'Design',
      financial_defaults: {
        ...design.financial_defaults,
        tax_name1: 'GST',
        tax_rate1: 10,
        product_cost: 30,
      },
    };
    const working = cloneProposalPackage(
      source,
      items.map((item) => (item.id === design.id ? catalogItem : item)),
      'Complete (copy)'
    );
    expect(working.group).toMatchObject({
      title: 'Complete (copy)',
      notes: 'Package scope',
      recommended: false,
    });
    expect(working.group.id).not.toBe(source.id);
    expect(working.items).toHaveLength(3);
    expect(
      working.items.some(
        (item) => item.id === discovery.id || item.id === support.id
      )
    ).toBe(false);
    const copy = working.items.find((item) => item.title === design.title)!;
    expect(copy).toMatchObject({
      product_id: catalogItem.product_id,
      product_key: catalogItem.product_key,
      quantity: 2,
      unit_price: 90,
      financial_defaults: catalogItem.financial_defaults,
      comparison_key: design.id,
    });
    expect(copy.id).not.toBe(design.id);
    expect(copy.financial_defaults).not.toBe(catalogItem.financial_defaults);
    const copiedOption = working.items.find(
      (item) => item.title === training.title
    )!;
    expect(copiedOption.id).not.toBe(training.id);
    expect(copiedOption.optional_scope).toEqual({
      type: 'item',
      item_id: copy.id,
    });
    expect(working.group.item_ids).toContain(copy.id);
    expect(working.group.item_ids).not.toContain(copiedOption.id);
    copy.financial_defaults.tax_name1 = 'Changed';
    expect(catalogItem.financial_defaults.tax_name1).toBe('GST');
    expect(source.recommended).toBe(true);
  });

  it('saves copied options and price edits without changing original contents or selections', () => {
    const before = {
      ...newProposalDraft(),
      items,
      packages: [complete],
      selected_package_id: complete.id,
      selected: [training.id, support.id],
    };
    let working = cloneProposalPackage(complete, items, 'Complete (copy)');
    const copiedDesign = working.items.find(
      (item) => item.title === design.title
    )!;
    const copiedOption = working.items.find(
      (item) => item.title === training.title
    )!;
    working = addPackageDraftItem(working, {
      ...copiedDesign,
      unit_price: 100,
    });
    const after = saveProposalPackage(before, working);
    expect(after.items.find((item) => item.id === design.id)?.unit_price).toBe(
      90
    );
    expect(
      after.items.find((item) => item.id === copiedDesign.id)?.unit_price
    ).toBe(100);
    expect(
      after.items.find((item) => item.id === copiedOption.id)?.optional_scope
    ).toEqual({ type: 'item', item_id: copiedDesign.id });
    expect(after.selected).toEqual(before.selected);
    expect(after.selected_package_id).toBe(complete.id);
    expect(
      proposalPricing(after.items, after.packages, complete.id, after.selected)
        .total
    ).toBe(295);
    expect(
      proposalPricing(
        after.items,
        after.packages,
        working.group.id,
        after.selected
      ).total
    ).toBe(300);
    expect(
      proposalPricing(after.items, after.packages, working.group.id, [
        ...after.selected,
        copiedOption.id,
      ]).total
    ).toBe(315);
    expect(before.items).toEqual(items);
  });

  it('removes staged attached options together with a copied parent', () => {
    const working = cloneProposalPackage(complete, items, 'Complete (copy)');
    const copiedDesign = working.items.find(
      (item) => item.title === design.title
    )!;
    const reduced = removePackageDraftItem(working, copiedDesign.id);
    expect(reduced.items.map((item) => item.title)).toEqual([seo.title]);
    const after = saveProposalPackage(
      { ...newProposalDraft(), items, packages: [complete] },
      reduced
    );
    expect(
      after.items.filter(
        (item) => !items.some((source) => source.id === item.id)
      )
    ).toHaveLength(1);
    expect(after.items).toContain(training);
  });

  it('aligns cloned comparison rows while keeping different prices and unrelated instances separate', () => {
    const working = cloneProposalPackage(complete, items, 'Complete (copy)');
    const copiedDesign = working.items.find(
      (item) => item.title === design.title
    )!;
    const twice = cloneProposalPackage(
      working.group,
      working.items,
      'Another copy'
    );
    expect(
      twice.items.find((item) => item.title === design.title)?.comparison_key
    ).toBe(design.id);
    const unrelated = { ...design, id: 'independent-design' };
    const groups = [
      { id: complete.id, items: [design, seo] },
      {
        id: working.group.id,
        items: working.items
          .filter((item) => !item.optional_scope)
          .map((item) =>
            item.id === copiedDesign.id ? { ...item, unit_price: 100 } : item
          ),
      },
      { id: 'unrelated-package', items: [unrelated] },
    ];
    const rows = proposalComparisonRows(groups);
    expect(rows).toHaveLength(3);
    const designRow = rows.find((row) => row.id === design.id)!;
    expect(designRow.members[complete.id].unit_price).toBe(90);
    expect(designRow.members[working.group.id].unit_price).toBe(100);
    expect(rows.some((row) => row.id === unrelated.id)).toBe(true);
  });

  it('keeps repeated cloned instances within a package visible as separate comparison rows', () => {
    const second = {
      ...design,
      id: 'second-instance',
      comparison_key: design.id,
      unit_price: 100,
    };
    const group = { ...complete, item_ids: [design.id, second.id] };
    const working = cloneProposalPackage(group, [design, second], 'Copy');
    const rows = proposalComparisonRows([
      { id: group.id, items: [design, second] },
      { id: working.group.id, items: working.items },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.members[group.id].unit_price)).toEqual([
      90, 100,
    ]);
    expect(rows.map((row) => row.members[working.group.id].unit_price)).toEqual(
      [90, 100]
    );
  });
});
