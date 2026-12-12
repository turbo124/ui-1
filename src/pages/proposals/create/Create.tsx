import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { useCurrentUser } from '$app/common/hooks/useCurrentUser';
import { Default } from '$app/components/layouts/Default';
import { Modal } from '$app/components/Modal';
import { Spinner } from '$app/components/Spinner';
import {
  moveProposalPackage,
  newProposalDraft,
  ProposalDraft,
  proposalPreviewItems,
  removeProposalItem,
  removeProposalPackage,
  restoreProposalDraft,
  saveProposalPackage,
} from '../common/proposal-draft';
import { newProposalItem, ProposalItem } from '../common/proposal-item';
import {
  cloneProposalPackage,
  newProposalPackage,
  newProposalPackageDraft,
  ProposalPackage,
} from '../common/proposal-package';
import { ProposalItemEditor } from '../components/ProposalItemEditor';
import { ProposalPackageEditor } from '../components/ProposalPackageEditor';
import { ProposalPreview } from '../components/ProposalPreview';

function initialDraft(key: string) {
  try {
    return restoreProposalDraft(sessionStorage.getItem(key));
  } catch {
    return newProposalDraft();
  }
}

function Workspace({ storageKey }: { storageKey: string }) {
  const [t] = useTranslation();
  const text = (key: string, fallback: string) =>
    t(key, { defaultValue: fallback });
  const colors = useColorScheme();
  const [state, setState] = useState(() => initialDraft(storageKey));
  const [stored, setStored] = useState(true);
  const [undo, setUndo] = useState<{
    draft: ProposalDraft;
    message: string;
  } | null>(null);
  const editorHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(state));
      setStored(true);
    } catch {
      setStored(false);
    }
  }, [state, storageKey]);
  const update = (change: (current: ProposalDraft) => ProposalDraft) => {
    setUndo(null);
    setState(change);
  };
  const focusEditor = () =>
    requestAnimationFrame(() => {
      editorHeading.current?.focus({ preventScroll: true });
      if (window.matchMedia('(max-width: 1279px)').matches)
        editorHeading.current?.scrollIntoView({
          block: 'start',
          behavior: 'smooth',
        });
    });
  const beginItem = (item: ProposalItem) => {
    update((current) => ({
      ...current,
      editing: structuredClone(item),
      editing_package: null,
    }));
    focusEditor();
  };
  const beginPackage = (group: ProposalPackage) => {
    update((current) => ({
      ...current,
      editing_package: newProposalPackageDraft(group),
    }));
  };
  const clonePackage = (group: ProposalPackage) => {
    update((current) => {
      let title = t('proposal_package_copy_name', {
        defaultValue: '{{name}} (copy)',
        name: group.title,
      });
      let count = 2;
      while (current.packages.some((value) => value.title === title)) {
        title = t('proposal_package_copy_number', {
          defaultValue: '{{name}} (copy {{count}})',
          name: group.title,
          count,
        });
        count++;
      }
      return {
        ...current,
        editing_package: cloneProposalPackage(
          group,
          proposalPreviewItems(current),
          title
        ),
      };
    });
  };
  const removeItem = (item: ProposalItem) => {
    setUndo({
      draft: state,
      message: item.optional_scope
        ? text('proposal_option_removed', 'Optional item removed.')
        : text(
            'proposal_item_removed',
            'Item and its attached options removed.'
          ),
    });
    setState(removeProposalItem(state, item.id));
  };
  const removePackage = (group: ProposalPackage) => {
    setUndo({
      draft: state,
      message: text(
        'proposal_package_removed',
        'Package removed. Its items remain in the proposal.'
      ),
    });
    setState(removeProposalPackage(state, group.id));
  };
  const scope = state.editing.optional_scope;
  const editingSaved = state.items.some((item) => item.id === state.editing.id);
  const editingIncluded =
    !scope &&
    !state.packages.some((group) => group.item_ids.includes(state.editing.id));
  const parentTitle =
    scope?.type === 'item'
      ? state.items.find((item) => item.id === scope.item_id)?.title
      : null;

  return (
    <Default
      title={text('new_proposal', 'New proposal')}
      breadcrumbs={[
        { name: text('proposals', 'Proposals'), href: '/proposals' },
        {
          name: text('new_proposal', 'New proposal'),
          href: '/proposals/create',
        },
      ]}
    >
      <div className="space-y-5" data-cy="proposalItemWorkspace">
        <div>
          <h1 className="text-xl font-medium">
            {text('proposal_items', 'Proposal items')}
          </h1>
          <p className="text-sm" role="status">
            {stored
              ? text(
                  'proposal_preview_session',
                  'Item editor preview · changes are kept in this browser tab.'
                )
              : text(
                  'proposal_preview_memory',
                  'Browser storage is unavailable. Keep this page open to retain your changes.'
                )}
          </p>
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)] items-start gap-5">
          <section
            className="rounded-md border p-5 min-w-0 xl:sticky xl:top-20"
            style={{ backgroundColor: colors.$1, borderColor: colors.$24 }}
            aria-label={text('proposal_item_editor', 'Item editor')}
          >
            <h2
              ref={editorHeading}
              tabIndex={-1}
              className="text-lg font-medium mb-2 scroll-mt-24"
            >
              {editingSaved
                ? text('proposal_edit_item', 'Edit item')
                : state.editing.optional_scope
                  ? text('proposal_optional_item', 'Optional item')
                  : text('add_item', 'Add item')}
            </h2>
            {editingSaved && (
              <p
                className="font-medium mb-2 break-words"
                data-cy="proposalEditingItem"
              >
                {state.editing.title}
              </p>
            )}
            {editingIncluded && (
              <p className="text-sm mb-4" style={{ color: colors.$22 }}>
                {text('proposal_always_included', 'Always included')}
              </p>
            )}
            {parentTitle && (
              <p className="text-sm mb-4" style={{ color: colors.$22 }}>
                {text('proposal_only_with', 'Only with')} {parentTitle}
              </p>
            )}
            <div className="mt-4">
              <ProposalItemEditor
                key={state.editing.id}
                value={state.editing}
                items={state.items}
                onChange={(editing) =>
                  update((current) => ({ ...current, editing }))
                }
                onCancel={() => beginItem(newProposalItem())}
                onSave={(item) =>
                  update((current) => ({
                    ...current,
                    items: current.items.some((value) => value.id === item.id)
                      ? current.items.map((value) =>
                          value.id === item.id ? item : value
                        )
                      : [...current.items, item],
                    editing: newProposalItem(),
                  }))
                }
              />
            </div>
          </section>
          <ProposalPreview
            draft={state}
            notice={
              undo && (
                <div
                  role="status"
                  className="sticky top-20 z-10 border rounded-md p-3 flex flex-wrap items-center gap-3 shadow-sm"
                  style={{
                    borderColor: colors.$24,
                    backgroundColor: colors.$1,
                  }}
                >
                  <span className="text-sm">{undo.message}</span>
                  <button
                    type="button"
                    className="text-sm underline underline-offset-2"
                    onClick={() => {
                      setState(undo.draft);
                      setUndo(null);
                    }}
                  >
                    {text('undo', 'Undo')}
                  </button>
                </div>
              )
            }
            onAddItem={() => beginItem(newProposalItem())}
            onAddOption={(parent) =>
              beginItem(
                newProposalItem(
                  parent
                    ? { type: 'item', item_id: parent.id }
                    : { type: 'proposal' }
                )
              )
            }
            onEditItem={beginItem}
            onRemoveItem={removeItem}
            onCreatePackage={() => beginPackage(newProposalPackage())}
            onEditPackage={beginPackage}
            onClonePackage={clonePackage}
            onRemovePackage={removePackage}
            onMovePackage={(id, direction) =>
              update((current) => moveProposalPackage(current, id, direction))
            }
            onStyleChange={(style) =>
              update((current) => ({ ...current, style }))
            }
            onSelectPackage={(selected_package_id) =>
              update((current) => ({ ...current, selected_package_id }))
            }
            onToggleOption={(id, selected) =>
              update((current) => ({
                ...current,
                selected: selected
                  ? [...new Set([...current.selected, id])]
                  : current.selected.filter((value) => value !== id),
              }))
            }
          />
        </div>
      </div>
      <Modal
        visible={Boolean(state.editing_package)}
        onClose={() =>
          update((current) => ({ ...current, editing_package: null }))
        }
        title={
          state.packages.some(
            (group) => group.id === state.editing_package?.group.id
          )
            ? text('proposal_edit_package', 'Edit package')
            : text('proposal_new_package', 'New package')
        }
        size="large"
        zIndex={100}
        portal
      >
        {state.editing_package && (
          <ProposalPackageEditor
            key={state.editing_package.group.id}
            value={state.editing_package}
            items={state.items}
            onChange={(editing_package) =>
              update((current) => ({ ...current, editing_package }))
            }
            onCancel={() =>
              update((current) => ({ ...current, editing_package: null }))
            }
            onSave={(working) =>
              update((current) => saveProposalPackage(current, working))
            }
          />
        )}
      </Modal>
    </Default>
  );
}

export default function Create() {
  const company = useCurrentCompany();
  const user = useCurrentUser();
  if (!company?.id || !user?.id) return <Spinner />;
  // Keep the key so existing item-editor drafts migrate in place.
  const storageKey = `proposal-item-preview-v1:${company.id}:${user.id}`;
  return <Workspace key={storageKey} storageKey={storageKey} />;
}
