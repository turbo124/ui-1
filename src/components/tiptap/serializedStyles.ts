import { Extension, mergeAttributes } from '@tiptap/core';
import TaskItem from '@tiptap/extension-task-item';
import { Plugin } from '@tiptap/pm/state';

type StyleAttributes = Record<string, unknown>;
type StyleResolver = string | ((attributes: StyleAttributes) => string);

export const PRESENTATION_TABLE_ATTRIBUTE = 'presentationTable';
export const LIST_PARAGRAPH_ATTRIBUTE = 'listParagraph';

export const TASK_ITEM_LABEL_STYLE =
  'flex: 0 0 auto; margin-right: 0.5rem; user-select: none';
export const TASK_ITEM_CONTENT_STYLE = 'flex: 1 1 auto';

const headingStyles: Record<number, string> = {
  1: 'font-size: 2em; margin: 0.67em 0; font-weight: bold; line-height: 1.6',
  2: 'font-size: 1.5em; margin: 0.75em 0; font-weight: bold; line-height: 1.6',
  3: 'font-size: 1.17em; margin: 0.83em 0; font-weight: bold; line-height: 1.6',
  4: 'font-size: 1em; margin: 1em 0; font-weight: bold; line-height: 1.6',
};

const serializedStyles: Record<string, StyleResolver> = {
  paragraph: (attributes) =>
    attributes[LIST_PARAGRAPH_ATTRIBUTE]
      ? 'margin: 0; line-height: normal'
      : 'margin: 0 0 1em; line-height: 1.6',
  heading: (attributes) =>
    headingStyles[Number(attributes.level)] ?? headingStyles[1],
  bulletList: 'list-style-type: disc; padding-left: 1.5em; margin: 0 0 1em',
  orderedList: 'list-style-type: decimal; padding-left: 1.5em; margin: 0 0 1em',
  listItem: '',
  blockquote:
    'border-left: 3px solid rgba(128, 128, 128, 0.4); margin: 1em 0; padding-left: 1em',
  codeBlock:
    "background-color: rgba(175, 184, 193, 0.2); border-radius: 6px; padding: 1em; margin: 1em 0; overflow-x: auto; font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace; white-space: pre-wrap; line-height: 1.6",
  code: "background-color: rgba(175, 184, 193, 0.2); padding: 0.2em 0.4em; margin: 0; font-size: 85%; border-radius: 6px; font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace",
  link: 'color: #2563eb; text-decoration: underline',
  image: 'max-width: 100%; height: auto; border-radius: 6px; margin: 1em 0',
  table: (attributes) =>
    attributes.role === 'presentation'
      ? 'border-collapse: collapse; margin: 0'
      : 'border-collapse: collapse; margin: 1em 0; width: 100%',
  tableRow: '',
  tableCell: (attributes) =>
    attributes[PRESENTATION_TABLE_ATTRIBUTE]
      ? 'border: none; padding: 0; min-width: 0'
      : 'border: 1px solid rgba(128, 128, 128, 0.4); padding: 8px 12px; text-align: left; min-width: 50px',
  tableHeader: (attributes) =>
    attributes[PRESENTATION_TABLE_ATTRIBUTE]
      ? 'border: none; padding: 0; min-width: 0; background-color: transparent; font-weight: normal'
      : 'border: 1px solid rgba(128, 128, 128, 0.4); padding: 8px 12px; text-align: left; min-width: 50px; background-color: rgba(175, 184, 193, 0.2); font-weight: 600',
  taskList: 'list-style: none; padding: 0; margin: 0 0 1em',
  taskItem: 'display: flex; align-items: flex-start; margin: 0.5em 0',
  horizontalRule:
    'border: 0; border-top: 1px solid rgba(128, 128, 128, 0.4); margin: 1em 0',
  hardBreak: '',
};

export const SERIALIZED_STYLE_TYPES = Object.keys(serializedStyles);

export function getSerializedStyle(
  type: string,
  attributes: StyleAttributes = {}
): string | undefined {
  const resolver = serializedStyles[type];

  if (resolver === undefined) {
    return undefined;
  }

  const defaultStyle =
    typeof resolver === 'function' ? resolver(attributes) : resolver;
  const existingStyle =
    typeof attributes.style === 'string' ? attributes.style : '';
  const mergedAttributes = mergeAttributes(
    defaultStyle ? { style: defaultStyle } : {},
    existingStyle ? { style: existingStyle } : {},
    type === 'paragraph' && attributes[LIST_PARAGRAPH_ATTRIBUTE]
      ? { style: 'margin: 0; line-height: normal' }
      : {}
  );

  return mergedAttributes.style;
}

export const SerializedStyles = Extension.create({
  name: 'serializedStyles',

  addGlobalAttributes() {
    return [
      ...SERIALIZED_STYLE_TYPES.map((type) => ({
        types: [type],
        attributes: {
          style: {
            default: null,
            parseHTML: (element: HTMLElement) =>
              element.getAttribute('style') || null,
            renderHTML: (attributes: StyleAttributes) => {
              const style = getSerializedStyle(type, attributes);

              return style ? { style } : {};
            },
          },
        },
      })),
      {
        types: ['paragraph'],
        attributes: {
          [LIST_PARAGRAPH_ATTRIBUTE]: {
            default: false,
            rendered: false,
            parseHTML: (element: HTMLElement) =>
              element.parentElement?.tagName.toLowerCase() === 'li',
          },
        },
      },
    ];
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        appendTransaction: (transactions, _oldState, newState) => {
          if (!transactions.some((transaction) => transaction.docChanged)) {
            return null;
          }

          const transaction = newState.tr;
          let changed = false;

          newState.doc.descendants((node, position, parent) => {
            if (node.type.name !== 'paragraph') {
              return;
            }

            const isListParagraph =
              parent?.type.name === 'listItem' ||
              parent?.type.name === 'taskItem';

            if (
              Boolean(node.attrs[LIST_PARAGRAPH_ATTRIBUTE]) === isListParagraph
            ) {
              return;
            }

            transaction.setNodeMarkup(position, undefined, {
              ...node.attrs,
              [LIST_PARAGRAPH_ATTRIBUTE]: isListParagraph,
            });
            changed = true;
          });

          return changed ? transaction : null;
        },
      }),
    ];
  },
});

export const StyledTaskItem = TaskItem.extend({
  renderHTML({ node, HTMLAttributes }) {
    return [
      'li',
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
        'data-type': this.name,
      }),
      [
        'label',
        { style: TASK_ITEM_LABEL_STYLE },
        [
          'input',
          {
            type: 'checkbox',
            checked: node.attrs.checked ? 'checked' : null,
          },
        ],
        ['span'],
      ],
      ['div', { style: TASK_ITEM_CONTENT_STYLE }, 0],
    ];
  },
});
