import type { ComponentProps, ReactNode } from 'react';

export function Checkbox(
  props: ComponentProps<'input'> & { cypressRef?: string }
) {
  const { cypressRef, ...rest } = props;
  return <input {...rest} type="checkbox" readOnly data-cy={cypressRef} />;
}
export function Button({
  children,
  onClick,
  disabled,
}: {
  children?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}
export const Guard = ({ component }: { component: ReactNode }) => component;
export function Actions(props: {
  filter: string;
  onFilterChange: (value: string) => void;
  onStatusChange: (value: string[]) => void;
  onCustomFilterChange?: (value: string[]) => void;
  children?: ReactNode;
}) {
  return (
    <div>
      <input
        aria-label="Filter"
        value={props.filter}
        onChange={(event) => props.onFilterChange(event.target.value)}
      />
      <button onClick={() => props.onStatusChange(['archived'])}>
        Archived
      </button>
      <button onClick={() => props.onCustomFilterChange?.(['paid'])}>
        Paid
      </button>
      {props.children}
    </div>
  );
}
export function Pagination(props: {
  currentPage: number;
  currentPerPage: string;
  onPageChange: (page: number) => void;
  onRowsChange: (value: string) => void;
}) {
  return (
    <div>
      <button onClick={() => props.onPageChange(props.currentPage + 1)}>
        Next page
      </button>
      <span data-testid="page">{props.currentPage}</span>
      <select
        aria-label="Rows"
        value={props.currentPerPage}
        onChange={(event) => props.onRowsChange(event.target.value)}
      >
        {['10', '50', '100'].map((value) => (
          <option key={value}>{value}</option>
        ))}
      </select>
    </div>
  );
}
export function DateRangePicker({
  columnId,
  onDateRangeChange,
}: {
  columnId: string;
  onDateRangeChange: (column: string, start: string, end: string) => void;
}) {
  return (
    <>
      <button
        onClick={(event) => {
          event.stopPropagation();
          onDateRangeChange(columnId, '2026-11-01', '2026-11-30');
        }}
      >
        Set dates
      </button>
      <button
        onClick={(event) => {
          event.stopPropagation();
          onDateRangeChange(columnId, '', '');
        }}
      >
        Clear dates
      </button>
    </>
  );
}
export function FilterColumn({
  selectedValues,
  onChange,
}: {
  selectedValues: string[];
  onChange: (values: string[]) => void;
}) {
  return (
    <button
      onClick={(event) => {
        event.stopPropagation();
        onChange(selectedValues.length ? [] : ['owner']);
      }}
    >
      Toggle owner
    </button>
  );
}
