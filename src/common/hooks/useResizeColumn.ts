import { atom, useAtomValue, useSetAtom } from 'jotai';
import { atomWithStorage } from 'jotai/utils';
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

export const currentWidthAtom = atomWithStorage<Record<string, number>>(
  'columnWidths',
  {}
);

interface WidthMigration {
  key: string;
  legacyKey: string;
}

export function migrateColumnWidths(
  widths: Record<string, number>,
  migrations: readonly WidthMigration[]
) {
  let next = widths;
  for (const { key, legacyKey } of migrations) {
    if (next[key] === undefined && widths[legacyKey] !== undefined) {
      if (next === widths) next = { ...widths };
      next[key] = widths[legacyKey];
    }
  }
  return next;
}

export function useMigrateColumnWidths(migrations: readonly WidthMigration[]) {
  const needsMigrationAtom = useMemo(
    () =>
      atom((get) => {
        const widths = get(currentWidthAtom);
        return migrations.some(
          ({ key, legacyKey }) =>
            widths[key] === undefined && widths[legacyKey] !== undefined
        );
      }),
    [migrations]
  );
  const needsMigration = useAtomValue(needsMigrationAtom);
  const setWidths = useSetAtom(currentWidthAtom);
  useLayoutEffect(() => {
    if (needsMigration) {
      setWidths((widths) => migrateColumnWidths(widths, migrations));
    }
  }, [needsMigration, migrations, setWidths]);
}

// Encode the entire key to avoid collisions between columns and API paths.
export function columnWidthVariable(key: string) {
  return `--column-width-${Array.from(key, (character) => character.codePointAt(0)!.toString(16)).join('-')}`;
}

export function useColumnWidth(key: string | undefined) {
  const widthAtom = useMemo(
    () => atom((get) => (key ? (get(currentWidthAtom)[key] ?? -1) : -1)),
    [key]
  );
  return useAtomValue(widthAtom);
}

export function columnWidthStyle(
  key: string | undefined,
  width: number,
  fallback = 'auto'
) {
  return key
    ? `var(${columnWidthVariable(key)}, ${width > 0 ? `${width}px` : fallback})`
    : undefined;
}

interface Drag {
  startX: number;
  startWidth: number;
  width: number;
  moved: boolean;
  frame: number | null;
  table: HTMLTableElement;
  cursor: string;
  userSelect: string;
  previousWidth: string;
}

export function useResizeColumn(resizable: string | undefined) {
  const thRef = useRef<HTMLTableCellElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const [isResizing, setIsResizing] = useState(false);
  const currentWidth = useColumnWidth(resizable);
  const setWidths = useSetAtom(currentWidthAtom);
  const variable = resizable ? columnWidthVariable(resizable) : undefined;

  const setCurrentWidth = useCallback(
    (width: number) => {
      if (!resizable) return;
      setWidths((previous) =>
        previous[resizable] === width
          ? previous
          : { ...previous, [resizable]: width }
      );
    },
    [resizable, setWidths]
  );

  // Each header owns one table-local CSS variable, including persisted widths.
  // Body/footer cells inherit it without mounting their own atom subscribers.
  useLayoutEffect(() => {
    const table = thRef.current?.closest('table');
    if (!variable || !table) return;
    if (currentWidth > 0)
      table.style.setProperty(variable, `${currentWidth}px`);
    else table.style.removeProperty(variable);
    return () => {
      table.style.removeProperty(variable);
    };
  }, [currentWidth, variable]);

  const finishDrag = useCallback(
    (persist: boolean) => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      if (drag.frame !== null) cancelAnimationFrame(drag.frame);
      document.body.style.cursor = drag.cursor;
      drag.table.style.userSelect = drag.userSelect;
      drag.table.classList.remove('is-resizing');
      if (persist && drag.moved) {
        if (variable) drag.table.style.setProperty(variable, `${drag.width}px`);
        setCurrentWidth(drag.width);
        suppressClick.current = true;
      } else if (variable) {
        if (drag.previousWidth)
          drag.table.style.setProperty(variable, drag.previousWidth);
        else drag.table.style.removeProperty(variable);
      }
      if (persist) setIsResizing(false);
    },
    [setCurrentWidth, variable]
  );

  const handleMouseMove = useCallback(
    (event: MouseEvent | React.MouseEvent) => {
      const drag = dragRef.current;
      if (!drag || !variable) return;
      drag.width = Math.max(40, drag.startWidth + event.clientX - drag.startX);
      drag.moved = drag.width !== drag.startWidth;
      if (drag.frame !== null) return;
      drag.frame = requestAnimationFrame(() => {
        drag.frame = null;
        drag.table.style.setProperty(variable, `${drag.width}px`);
      });
    },
    [variable]
  );

  const handleMouseUp = useCallback(() => finishDrag(true), [finishDrag]);

  useEffect(() => {
    if (!isResizing) return;
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleMouseUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleMouseUp);
      finishDrag(false);
    };
  }, [isResizing, handleMouseMove, handleMouseUp, finishDrag]);

  const inResizeZone = useCallback((event: MouseEvent | React.MouseEvent) => {
    const header = thRef.current;
    return Boolean(
      header && event.clientX >= header.getBoundingClientRect().right - 15
    );
  }, []);

  const handleMouseDown = useCallback(
    (event: React.MouseEvent) => {
      suppressClick.current = false;
      const header = thRef.current;
      const table = header?.closest('table');
      if (
        !resizable ||
        event.button !== 0 ||
        !header ||
        !table ||
        !inResizeZone(event)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      const width = header.getBoundingClientRect().width;
      dragRef.current = {
        startX: event.clientX,
        startWidth: width,
        width,
        moved: false,
        frame: null,
        table,
        cursor: document.body.style.cursor,
        userSelect: table.style.userSelect,
        previousWidth: variable ? table.style.getPropertyValue(variable) : '',
      };
      document.body.style.cursor = 'col-resize';
      table.style.userSelect = 'none';
      table.classList.add('is-resizing');
      setIsResizing(true);
    },
    [resizable, inResizeZone, variable]
  );

  const handleDoubleClick = useCallback(
    (event: React.MouseEvent) => {
      if (!resizable || !inResizeZone(event)) return;
      event.preventDefault();
      event.stopPropagation();
      setCurrentWidth(-1);
    },
    [resizable, inResizeZone, setCurrentWidth]
  );

  const handleClickCapture = useCallback((event: React.MouseEvent) => {
    if (!suppressClick.current) return;
    suppressClick.current = false;
    event.preventDefault();
    event.stopPropagation();
  }, []);

  return {
    thRef,
    currentWidth,
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    handleDoubleClick,
    handleClickCapture,
    setCurrentWidth,
    isResizing,
    inResizeZone,
  };
}
