import type { DateRangeEntry } from '$app/components/DataTable';

interface ColumnIdentity {
  column?: string;
  id: string;
}

export function getDataTableColumnKey(column: ColumnIdentity) {
  // Custom field `column` values are editable labels, and users can give two
  // fields the same label. Their field IDs already identify distinct displays.
  if (/^custom_value\d+$/.test(column.id)) return column.id;
  return column.column ?? column.id;
}

export function assertUniqueDataTableColumns(columns: ColumnIdentity[]) {
  const keys = new Set<string>();
  for (const column of columns) {
    const key = getDataTableColumnKey(column);
    if (keys.has(key)) {
      throw new Error(`Duplicate data table display column: ${key}`);
    }
    keys.add(key);
  }
}

// Versioned, unambiguous storage keys keep display columns independent of
// legacy field-based widths (and of the selection column).
export function getDataTableColumnWidthKey(path: string, column: string) {
  return `v2:${JSON.stringify([path, column])}`;
}

export const normalizeColumnName = (columnName: string): string => {
  if (!columnName) return '';
  return columnName.trimEnd();
};

export function buildDateRangeQueryParameter(
  entries: DateRangeEntry[]
): string {
  return entries
    .filter((entry) => entry.startDate.length > 0 && entry.endDate.length > 0)
    .map((entry) => `${entry.column},${entry.startDate},${entry.endDate}`)
    .join('|');
}
