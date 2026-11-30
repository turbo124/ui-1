/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import classNames from 'classnames';
import { atom, useAtom, useAtomValue, useSetAtom } from 'jotai';
import { sha256 } from 'js-sha256';
import { cloneDeep, get, isEqual } from 'lodash';
import React, {
  CSSProperties,
  Dispatch,
  memo,
  ReactElement,
  ReactNode,
  SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { MdArchive, MdDelete, MdEdit, MdRestore } from 'react-icons/md';
import { emitter } from '$app';
import {
  fullTableLatestDataAtom,
  invalidationQueryAtom,
} from '$app/common/atoms/data-table';
import { useColorScheme } from '$app/common/colors';
import { EntityState } from '$app/common/enums/entity-state';
import { Guard } from '$app/common/guards/Guard';
import {
  docuNinjaEndpoint,
  endpoint,
  getEntityState,
  isProduction,
} from '$app/common/helpers';
import {
  assertUniqueDataTableColumns,
  buildDateRangeQueryParameter,
  getDataTableColumnKey,
  getDataTableColumnWidthKey,
  normalizeColumnName,
} from '$app/common/helpers/data-table';
import { currentToken } from '$app/common/helpers/company-session';
import { request } from '$app/common/helpers/request';
import { route } from '$app/common/helpers/route';
import { toast } from '$app/common/helpers/toast/toast';
import {
  useCurrentCompanyUser,
  useGetCurrentCompanyUser,
} from '$app/common/hooks/useCurrentCompanyUser';
import { useDataTableOptions } from '$app/common/hooks/useDataTableOptions';
import { useDataTablePreferences } from '$app/common/hooks/useDataTablePreferences';
import { useDataTableUtilities } from '$app/common/hooks/useDataTableUtilities';
import { useDebouncedTableSave } from '$app/common/hooks/useDebouncedTableSave';
import { useReactSettings } from '$app/common/hooks/useReactSettings';
import { useMigrateColumnWidths } from '$app/common/hooks/useResizeColumn';
import { refetchByUrl } from '$app/common/hooks/useRefetch';
import CommonProps from '$app/common/interfaces/common-props.interface';
import { GenericSingleResourceResponse } from '$app/common/interfaces/generic-api-response';
import { Divider } from './cards/Divider';
import { Actions, SelectOption } from './datatables/Actions';
import { DateRangePicker } from './datatables/DateRangePicker';
import { Dropdown } from './dropdown/Dropdown';
import { DropdownElement } from './dropdown/DropdownElement';
import { FilterColumn } from './FilterColumn';
import { Button, Checkbox } from './forms';
import { Icon } from './icons/Icon';
import { Resource } from './PreviousNextNavigation';
import { Spinner } from './Spinner';
import {
  ColumnSortPayload,
  Pagination,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
} from './tables';
import { TFooter } from './tables/TFooter';

export interface DateRangeColumn {
  column: string;
  queryParameterKey: string;
  includeColumnNameInQuery?: boolean;
}

export interface DateRangeEntry {
  column: string;
  startDate: string;
  endDate: string;
  current: boolean;
}

export type DataTableColumns<T = any> = {
  column?: string;
  id: string;
  label: string;
  format?: (field: string | number, resource: T) => unknown;
  sortKey?: string;
}[];

export type FooterColumns<T = any> = {
  column: string;
  id: string;
  label: string;
  format: (
    field: (string | number)[],
    resource: T[]
  ) => ReactNode | string | number;
}[];

type CustomBulkActionContext<T> = {
  selectedIds: string[];
  selectedResources: T[];
  setSelected: Dispatch<SetStateAction<string[]>>;
};

export type CustomBulkAction<T> = (
  ctx: CustomBulkActionContext<T>
) => ReactNode;

interface StyleOptions {
  withoutBottomBorder?: boolean;
  withoutTopBorder?: boolean;
  withoutLeftBorder?: boolean;
  withoutRightBorder?: boolean;
  headerBackgroundColor?: string;
  thChildrenClassName?: string;
  thTextColor?: string;
  tBodyStyle?: CSSProperties;
  thClassName?: string;
  tdClassName?: string;
  thStyle?: CSSProperties;
  withoutThVerticalPadding?: boolean;
  useOnlyCurrentSortDirectionIcon?: boolean;
  thTextSize?: 'extraSmall' | 'small';
  disableThUppercase?: boolean;
  descIcon?: ReactNode;
  ascIcon?: ReactNode;
  withoutTdPadding?: boolean;
}

export interface FilterOption {
  label: string;
  value: string;
}

export interface FilterColumn {
  query_identifier: string;
  options: FilterOption[];
  column_id: string;
}

interface Props<T> extends CommonProps {
  resource: string;
  columns: DataTableColumns;
  endpoint: string;
  linkToCreate?: string;
  linkToEdit?: string;
  withResourcefulActions?: ReactNode[] | boolean;
  bulkRoute?: string;
  customActions?: any;
  bottomActionsKeys?: string[];
  customBulkActions?: CustomBulkAction<T>[];
  customFilters?: SelectOption[];
  customFilterPlaceholder?: string;
  defaultCustomFilterValues?: string[];
  withoutActions?: boolean;
  withoutPagination?: boolean;
  rightSide?: ReactNode;
  withoutPadding?: boolean;
  staleTime?: number;
  onTableRowClick?: (resource: T) => unknown;
  showRestore?: (resource: T) => boolean;
  showEdit?: (resource: T) => boolean;
  beforeFilter?: ReactNode;
  styleOptions?: StyleOptions;
  linkToCreateGuards?: Guard[];
  onBulkActionSuccess?: (
    resource: T[],
    action: 'archive' | 'delete' | 'restore'
  ) => void;
  onBulkActionCall?: (
    selectedIds: string[],
    action: 'archive' | 'restore' | 'delete'
  ) => void;
  hideEditableOptions?: boolean;
  dateRangeColumns?: DateRangeColumn[];
  excludeColumns?: string[];
  methodType?: 'GET' | 'POST';
  showArchive?: (resource: T) => boolean;
  showDelete?: (resource: T) => boolean;
  withoutDefaultBulkActions?: boolean;
  withoutStatusFilter?: boolean;
  queryIdentificator?: string;
  disableQuery?: boolean;
  footerColumns?: FooterColumns;
  withoutPerPageAsPreference?: boolean;
  withoutPageAsPreference?: boolean;
  withoutStoringPreferences?: boolean;
  withRecordScopedFilters?: boolean;
  recordScopeId?: string;
  withoutSortQueryParameter?: boolean;
  showRestoreBulk?: (selectedResources: T[]) => boolean;
  enableSavingFilterPreference?: boolean;
  applyManualHeight?: boolean;
  onDeleteBulkAction?: (selectedIds: string[]) => void;
  filterColumns?: FilterColumn[];
  withoutAllBulkActions?: boolean;
  onSelectedResourcesChange?: (selectedResources: T[]) => void;
  preSelected?: string[];
  emptyState?: ReactNode;
  afterRows?: ReactNode;
  beforeFilterInput?: ReactNode;
  withoutBottomRounding?: boolean;
  withoutBottomPadding?: boolean;
  useDocuNinjaApi?: boolean;
  endpointHeaders?: Record<string, string>;
  totalPagesPropPath?: string;
  totalRecordsPropPath?: string;
  withoutActionBulkPayloadPropertyForDeleteAction?: boolean;
  withoutIdsBulkPayloadPropertyForDeleteAction?: boolean;
  useDeleteMethod?: boolean;
  deleteBulkRoute?: string;
  useRestoreForDeletedResources?: boolean;
  disabledCreateButton?: boolean;
  filterParameterKey?: 'filter' | 'search';
  enableSavingLatestDataForNavigation?: boolean;
}

export type ResourceAction<T> = (resource: T) => ReactElement;

export type PerPage = '10' | '50' | '100';

export const dateRangeAtom = atom<DateRangeEntry[]>([]);
export const dataTableSelectedAtom = atom<Record<string, string[]>>({});
export const filterColumnsValuesAtom = atom<Record<string, string[]>>({});

function DataTableCheckbox({
  resourceId,
  resource,
  dataLength,
  onToggle,
  onSelectAll,
}: {
  resourceId?: string;
  resource: string;
  dataLength?: number;
  onToggle?: (id: string) => void;
  onSelectAll?: () => void;
}) {
  const selectionAtom = useMemo(
    () =>
      atom((get) => {
        const selected = get(dataTableSelectedAtom)[resource] ?? [];
        return resourceId
          ? selected.includes(resourceId)
          : selected.length === dataLength && Boolean(dataLength);
      }),
    [resource, resourceId, dataLength]
  );
  const checked = useAtomValue(selectionAtom);

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    event.stopPropagation();

    if (resourceId) {
      onToggle?.(resourceId);
    } else {
      onSelectAll?.();
    }
  };

  if (resourceId) {
    return (
      <Checkbox
        checked={checked}
        className="child-checkbox"
        value={resourceId}
        id={resourceId}
        cypressRef="dataTableCheckbox"
        onChange={handleInputChange}
      />
    );
  }

  return <Checkbox checked={checked} onChange={handleInputChange} />;
}

const EMPTY_ROWS: never[] = [];

function getTableAuthScope(user: ReturnType<typeof useCurrentCompanyUser>) {
  return JSON.stringify([
    user?.company?.id,
    user?.user?.id,
    user?.permissions,
    user?.permissions_updated_at,
    user?.is_admin,
    user?.is_owner,
  ]);
}

export function DataTable<T extends object>(props: Props<T>) {
  const companyUser = useCurrentCompanyUser();
  const getCurrentCompanyUser = useGetCurrentCompanyUser();
  const authScope = getTableAuthScope(companyUser);
  const serializedHeaders =
    props.endpointHeaders &&
    JSON.stringify(
      Object.entries(props.endpointHeaders).sort(([left], [right]) =>
        left.localeCompare(right)
      )
    );
  // Auth changes partition cached results without putting bearer tokens in keys.
  const headerScope = useMemo(
    () => (serializedHeaders ? sha256(serializedHeaders) : undefined),
    [serializedHeaders]
  );
  const activeHeaderScope = useRef(headerScope);
  activeHeaderScope.current = headerScope;
  const requestToken = companyUser?.token?.token ?? currentToken();
  const canSavePreferences = useCallback(
    () =>
      getTableAuthScope(getCurrentCompanyUser()) === authScope &&
      currentToken() === requestToken &&
      activeHeaderScope.current === headerScope,
    [getCurrentCompanyUser, authScope, headerScope, requestToken]
  );
  const baseEndpoint = new URL(
    props.useDocuNinjaApi
      ? docuNinjaEndpoint(props.endpoint)
      : endpoint(props.endpoint)
  );
  // Query parameters identify requests, not component lifetime. Record callers
  // explicitly identify their scope so presentation changes retain table state.
  const scopeKey = JSON.stringify([
    authScope,
    baseEndpoint.origin,
    baseEndpoint.pathname,
    props.resource,
    props.recordScopeId,
    props.useDocuNinjaApi,
    headerScope,
  ]);

  return (
    <DataTableContent
      key={scopeKey}
      {...props}
      scopeKey={scopeKey}
      baseEndpoint={baseEndpoint.href}
      canSavePreferences={canSavePreferences}
    />
  );
}

function DataTableContent<T extends object>(
  props: Props<T> & {
    scopeKey: string;
    baseEndpoint: string;
    canSavePreferences: () => boolean;
  }
) {
  const [t] = useTranslation();

  const queryClient = useQueryClient();

  const colors = useColorScheme();
  const options = useDataTableOptions();
  const reactSettings = useReactSettings();

  const tableBorderStyle = useMemo(
    () => ({ borderColor: colors.$20 }),
    [colors.$20]
  );

  // A render owns its URL. Effects and overlapping requests must never mutate
  // the endpoint captured by another query.
  const apiEndpoint = new URL(props.baseEndpoint);
  // Preference defaults must come from the endpoint before request parameters
  // overwrite them with the user's current sort/filter state.
  const preferenceEndpoint = new URL(props.baseEndpoint);

  const setInvalidationQueryAtom = useSetAtom(invalidationQueryAtom);
  const setFullTableLatestDataAtom = useSetAtom(fullTableLatestDataAtom);

  const {
    styleOptions,
    customFilters,
    defaultCustomFilterValues,
    onBulkActionCall,
    hideEditableOptions = false,
    dateRangeColumns = [],
    excludeColumns = [],
    methodType = 'GET',
    queryIdentificator,
    disableQuery,
    footerColumns = [],
    bottomActionsKeys = [],
    withoutPerPageAsPreference = false,
    withoutSortQueryParameter = false,
    showRestoreBulk,
    enableSavingFilterPreference = false,
    totalPagesPropPath,
    totalRecordsPropPath,
    onDeleteBulkAction,
    withoutPageAsPreference = false,
    withoutStoringPreferences = false,
    withRecordScopedFilters = false,
    recordScopeId,
    filterColumns,
    onSelectedResourcesChange,
    preSelected = [],
    emptyState,
    beforeFilterInput,
    withoutBottomRounding = false,
    withoutBottomPadding = false,
    withoutActionBulkPayloadPropertyForDeleteAction = false,
    withoutIdsBulkPayloadPropertyForDeleteAction = false,
    useDeleteMethod = false,
    deleteBulkRoute,
    useRestoreForDeletedResources = false,
    disabledCreateButton = false,
    filterParameterKey = 'filter',
    enableSavingLatestDataForNavigation = false,
  } = props;

  const [filter, setFilter] = useState<string>('');
  const [customFilter, setCustomFilter] = useState<string[] | undefined>(
    defaultCustomFilterValues
  );
  const [currentPage, setCurrentPage] = useState<number>(
    Number(apiEndpoint.searchParams.get('page')) || 1
  );
  const [perPage, setPerPage] = useState<PerPage>(
    (apiEndpoint.searchParams.get('per_page') as PerPage) || '10'
  );
  const [sort, setSort] = useState<string>(
    apiEndpoint.searchParams.get('sort') || 'id|asc'
  );
  const [sortedBy, setSortedBy] = useState<string | undefined>(undefined);
  const [status, setStatus] = useState<string[]>(
    apiEndpoint.searchParams.get('status')?.split(',') || ['active']
  );
  const [dateRangeEntries, setDateRangeEntries] = useAtom(dateRangeAtom);
  const dateRangeQueryParameter = useMemo(
    () => buildDateRangeQueryParameter(dateRangeEntries),
    [dateRangeEntries]
  );
  const [selected, setSelected] = useState<string[]>([]);
  const setGlobalSelected = useSetAtom(dataTableSelectedAtom);

  const [isInitialConfiguration, setIsInitialConfiguration] =
    useState<boolean>(true);
  const [arePreferencesApplied, setArePreferencesApplied] =
    useState<boolean>(false);
  const [filterColumnsValues, setFilterColumnsValues] = useAtom(
    filterColumnsValuesAtom
  );
  const [selectedResources, setSelectedResources] = useState<T[]>([]);

  const setStatusIfChanged = useCallback<Dispatch<SetStateAction<string[]>>>(
    (value) => {
      setStatus((current) => {
        const next = value instanceof Function ? value(current) : value;

        return isEqual(current, next) ? current : next;
      });
    },
    []
  );

  const setCustomFilterIfChanged = useCallback<
    Dispatch<SetStateAction<string[] | undefined>>
  >((value) => {
    setCustomFilter((current) => {
      const next = value instanceof Function ? value(current) : value;

      return isEqual(current ?? [], next ?? []) ? current : next;
    });
  }, []);

  const { handleUpdateTableFilters } = useDataTablePreferences({
    apiEndpoint: preferenceEndpoint,
    isInitialConfiguration,
    customFilter,
    setCurrentPage,
    setCustomFilter: setCustomFilterIfChanged,
    setFilter,
    setPerPage,
    setSort,
    setSortedBy,
    setStatus: setStatusIfChanged,
    setArePreferencesApplied,
    tableKey: `${props.resource}s`,
    customFilters,
    defaultCustomFilterValues,
    withoutStoringPerPage: withoutPerPageAsPreference,
    withoutStoringPage: withoutPageAsPreference,
    withoutStoringPreferences,
    withRecordScopedFilters,
    recordScopeId,
    enableSavingFilterPreference,
  });

  const {
    defaultOptions,
    defaultCustomFilterOptions,
    handleChangingCustomFilters,
  } = useDataTableUtilities({
    apiEndpoint,
    isInitialConfiguration,
    tableKey: `${props.resource}s`,
    customFilter,
    customFilters,
    defaultCustomFilterValues,
    withoutStoringPreferences,
    withRecordScopedFilters,
  });

  const normalizeNumericCommas = (value: string): string => {
    return value.replace(/(\d),(\d)/g, '$1.$2');
  };

  // Construct the complete request before subscribing to the query. Only
  // preference persistence is debounced; query identity and request URL agree.
  apiEndpoint.searchParams.set('per_page', perPage);
  apiEndpoint.searchParams.set('page', currentPage.toString());
  apiEndpoint.searchParams.set(
    filterParameterKey,
    filter.length ? normalizeNumericCommas(filter) : filter
  );

  handleChangingCustomFilters();

  if (
    !withoutSortQueryParameter ||
    (withoutSortQueryParameter && sort !== 'id|asc')
  ) {
    apiEndpoint.searchParams.set('sort', sort);
  }

  const customStatusValues = (customFilters || [])
    .filter(
      (currentFilter) =>
        currentFilter.queryKey === 'status' &&
        customFilter?.includes(currentFilter.value)
    )
    .map((currentFilter) => currentFilter.value);

  const mergedStatusValues = Array.from(
    new Set([...(status as string[]), ...customStatusValues])
  );

  apiEndpoint.searchParams.set('status', mergedStatusValues.join(','));

  dateRangeColumns.forEach((dateRangeColumn) => {
    apiEndpoint.searchParams.delete(dateRangeColumn.queryParameterKey);
  });

  if (dateRangeColumns.length) {
    dateRangeEntries
      .filter((entry) => entry.startDate.length > 0 && entry.endDate.length > 0)
      .forEach((entry) => {
        const currentDateRangeColumn = dateRangeColumns.find(
          (column) => column.column === entry.column
        );

        if (currentDateRangeColumn) {
          if (currentDateRangeColumn.includeColumnNameInQuery) {
            apiEndpoint.searchParams.set(
              currentDateRangeColumn.queryParameterKey,
              `${entry.column},${entry.startDate},${entry.endDate}`
            );
          } else {
            apiEndpoint.searchParams.set(
              currentDateRangeColumn.queryParameterKey,
              `${entry.startDate},${entry.endDate}`
            );
          }
        }
      });
  }

  if (Object.keys(filterColumnsValues).length) {
    (filterColumns || []).forEach((filterColumn) => {
      if (filterColumnsValues[filterColumn.column_id]) {
        apiEndpoint.searchParams.set(
          filterColumn.query_identifier,
          filterColumnsValues[filterColumn.column_id].join(',')
        );
      }
    });
  }

  useEffect(() => {
    setIsInitialConfiguration(false);
  }, []);

  const preferenceValues = useMemo(
    () => ({
      filter,
      sortedBy,
      sort,
      currentPage,
      status,
      perPage,
      customFilter,
    }),
    [filter, sortedBy, sort, currentPage, status, perPage, customFilter]
  );
  useDebouncedTableSave({
    enabled: arePreferencesApplied && !withoutStoringPreferences,
    value: preferenceValues,
    canSave: props.canSavePreferences,
    save: (values) =>
      handleUpdateTableFilters(
        values.filter,
        values.sortedBy,
        values.sort,
        values.currentPage,
        values.status,
        values.perPage
      ),
  });

  useEffect(() => {
    return () => {
      setSelected([]);
      setDateRangeEntries([]);
      setGlobalSelected((current) => ({
        ...current,
        [props.resource]: [],
      }));
    };
  }, []);

  const { data, isPending, isLoading, isFetching, isError, refetch } = useQuery(
    {
      queryKey: [
        ...(queryIdentificator ? [queryIdentificator] : []),
        apiEndpoint.pathname,
        props.endpoint,
        perPage,
        currentPage,
        filter,
        sort,
        status,
        customFilter,
        ...(dateRangeQueryParameter.length > 0
          ? [dateRangeQueryParameter]
          : []),
        filterColumnsValues,
        props.scopeKey,
        methodType,
        apiEndpoint.href,
      ],

      queryFn: ({ signal }) =>
        request(
          methodType,
          apiEndpoint.href,
          {},
          { headers: props.endpointHeaders, signal }
        ),

      staleTime: props.staleTime ?? Infinity,
      enabled: !disableQuery && arePreferencesApplied,
    }
  );

  const currentData: T[] = data?.data?.data ?? EMPTY_ROWS;

  useEffect(() => {
    setGlobalSelected((current) => ({
      ...current,
      [props.resource]: selected,
    }));
  }, [selected, props.resource, setGlobalSelected]);

  useEffect(() => {
    if (!selected?.length) {
      setSelectedResources([]);
      return;
    }

    setSelectedResources((prevSelected) => {
      const fromCurrent = currentData.filter((resource: T) =>
        selected?.includes(resource?.['id' as keyof T] as string)
      );

      const fromPrevious = prevSelected.filter((resource: T) => {
        const id = resource?.['id' as keyof T] as string;
        return (
          selected.includes(id) &&
          !currentData.some((r: T) => r?.['id' as keyof T] === id)
        );
      });

      return [...fromPrevious, ...fromCurrent];
    });
  }, [currentData, selected]);

  const showRestoreBulkAction = () => {
    return selectedResources.every(
      (resource: T) => getEntityState(resource) !== EntityState.Active
    );
  };

  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  const bulk = useCallback(
    (action: 'archive' | 'restore' | 'delete', id?: string) => {
      toast.processing();

      const method = 'POST';

      const route =
        useDeleteMethod && action === 'delete'
          ? deleteBulkRoute
          : (props.bulkRoute ?? `${props.endpoint}/bulk`);

      const updatedIds = { ids: id ? [id] : Array.from(selectedRef.current) };

      request(
        method,
        props.useDocuNinjaApi
          ? docuNinjaEndpoint(route as string, { id })
          : endpoint(route as string),
        {
          action: action,
          ...updatedIds,
        },
        { headers: props.endpointHeaders }
      )
        .then((response: GenericSingleResourceResponse<T[]>) => {
          toast.success(`${action}d_${props.resource}`);

          props.onBulkActionSuccess?.(response.data.data, action);

          window.dispatchEvent(
            new CustomEvent('invalidate.combobox.queries', {
              detail: {
                url: props.useDocuNinjaApi
                  ? docuNinjaEndpoint(props.endpoint)
                  : endpoint(props.endpoint),
              },
            })
          );
        })
        .finally(() => {
          if (queryIdentificator) {
            queryClient.invalidateQueries({ queryKey: [queryIdentificator] });
          }

          refetchByUrl([props.endpoint, apiEndpoint.pathname]);
          setSelected([]);
        });
    },
    [
      useDeleteMethod,
      deleteBulkRoute,
      props.bulkRoute,
      props.endpoint,
      props.useDocuNinjaApi,
      props.endpointHeaders,
      props.resource,
      props.onBulkActionSuccess,
      queryIdentificator,
      queryClient,
      apiEndpoint.pathname,
    ]
  );

  const showCustomBulkActionDivider = useMemo(() => {
    return props.customBulkActions
      ? props.customBulkActions.some((action) =>
          React.isValidElement(
            action({
              selectedIds: selected,
              selectedResources,
              setSelected,
            })
          )
        )
      : false;
  }, [props.customBulkActions, selected, selectedResources]);

  const handleDateRangeColumnClick = (columnId: string) => {
    setDateRangeEntries((current) => {
      const currentColumnIndex = current.findIndex(
        (entry) => entry.column === columnId
      );

      if (currentColumnIndex !== -1) {
        return current.map((entry, index) => ({
          ...entry,
          current: index === currentColumnIndex,
        }));
      }

      return [
        ...current.map((entry) => ({ ...entry, current: false })),
        {
          column: columnId,
          startDate: '',
          endDate: '',
          current: true,
        },
      ];
    });
  };

  const handleDateRangeChange = useCallback(
    (columnId: string, startDate: string, endDate: string) => {
      setDateRangeEntries((current) => {
        if (startDate.length === 0 && endDate.length === 0) {
          return current.filter((entry) => entry.column !== columnId);
        }

        const existingIndex = current.findIndex(
          (entry) => entry.column === columnId
        );

        if (existingIndex !== -1) {
          return current.map((entry) =>
            entry.column === columnId ? { ...entry, startDate, endDate } : entry
          );
        }

        return [
          ...current,
          {
            column: columnId,
            startDate,
            endDate,
            current: true,
          },
        ];
      });
    },
    [setDateRangeEntries]
  );

  const getDateRangeEntryForColumn = useCallback(
    (columnId: string): DateRangeEntry | undefined => {
      return dateRangeEntries.find((entry) => entry.column === columnId);
    },
    [dateRangeEntries]
  );

  const getFooterColumn = (columnKey: string | undefined) => {
    if (!columnKey) {
      return undefined;
    }

    return footerColumns.find(
      (footerColumn) =>
        normalizeColumnName(footerColumn.column) ===
        normalizeColumnName(columnKey)
    );
  };

  const getColumnValues = (columnId: string) => {
    return currentData.map(
      (resource: T) => resource[columnId as keyof typeof resource]
    ) as (string | number)[];
  };

  const handleCheckboxClick = useCallback((id: string) => {
    setSelected((current) =>
      current.includes(id) ? current.filter((v) => v !== id) : [...current, id]
    );
  }, []);

  const handleAllCheckboxClick = useCallback(() => {
    if (currentData.length === 0) {
      setSelected([]);
    } else if (
      selected.length === currentData.length &&
      currentData.length > 0
    ) {
      setSelected([]);
    } else {
      setSelected(currentData.map((resource: any) => resource.id) || []);
    }
  }, [selected, currentData]);

  useEffect(() => {
    setInvalidationQueryAtom(apiEndpoint.pathname);
    return () => {
      if (isProduction()) setInvalidationQueryAtom(undefined);
    };
  }, [apiEndpoint.pathname, setInvalidationQueryAtom]);

  useEffect(() => {
    if (enableSavingLatestDataForNavigation) {
      setFullTableLatestDataAtom(
        currentData.length
          ? {
              type: props.resource,
              resources: currentData as unknown as Resource[],
            }
          : undefined
      );
    }
  }, [
    currentData,
    enableSavingLatestDataForNavigation,
    props.resource,
    setFullTableLatestDataAtom,
  ]);

  useEffect(() => {
    if (
      data &&
      !isFetching &&
      !isError &&
      currentData.length === 0 &&
      currentPage > 1
    ) {
      setCurrentPage(1);
    }
  }, [data, currentData.length, currentPage, isFetching, isError]);

  useEffect(() => {
    if (!isPending && !isError && Number(perPage) <= selected.length) {
      setSelected(
        currentData
          .map((resource: any) => resource.id)
          .filter((resourceId: string) => selected.includes(resourceId)) || []
      );
    }
  }, [currentData, perPage, isPending, isError]);

  useEffect(() => {
    const handleBulkCompleted = () => setSelected([]);
    emitter.on('bulk.completed', handleBulkCompleted);
    return () => emitter.off('bulk.completed', handleBulkCompleted);
  }, []);

  useEffect(() => {
    const handleDeselectResource = (id: string) => {
      setSelected((current) => current.filter((v) => v !== id));
    };

    emitter.on('deselect.resource', handleDeselectResource);

    return () => {
      emitter.off('deselect.resource', handleDeselectResource);
    };
  }, []);

  useEffect(() => {
    if (preSelected?.length && isInitialConfiguration) {
      setSelected(cloneDeep(preSelected));
    }
  }, [preSelected, isInitialConfiguration]);

  useEffect(() => {
    onSelectedResourcesChange?.(selectedResources);
  }, [selectedResources]);

  const visibleColumns = useMemo(() => {
    const columns = props.columns
      .map((column, index) => ({
        ...column,
        sourceIndex: index,
        displayKey: getDataTableColumnKey(column),
        widthKey: getDataTableColumnWidthKey(
          apiEndpoint.pathname,
          getDataTableColumnKey(column)
        ),
      }))
      .filter((column) => !excludeColumns.includes(column.id));
    if (import.meta.env.DEV) assertUniqueDataTableColumns(columns);
    return columns;
  }, [props.columns, props.excludeColumns, apiEndpoint.pathname]);
  const widthMigrations = useMemo(
    () =>
      visibleColumns.map((column) => ({
        key: column.widthKey,
        legacyKey: `${apiEndpoint.pathname}.${column.id}`,
      })),
    [visibleColumns, apiEndpoint.pathname]
  );
  useMigrateColumnWidths(widthMigrations);
  const selectedIds = useMemo(() => new Set(selected), [selected]);
  const rowProps = useMemo(
    () => ({
      resource: props.resource,
      withoutActions: props.withoutActions,
      hideEditableOptions,
      styleOptions,
      onTableRowClick: props.onTableRowClick,
      withResourcefulActions: props.withResourcefulActions,
      linkToEdit: props.linkToEdit,
      showEdit: props.showEdit,
      showArchive: props.showArchive,
      showDelete: props.showDelete,
      showRestore: props.showRestore,
      customActions: props.customActions,
      bottomActionsKeys,
    }),
    [
      props.resource,
      props.withoutActions,
      hideEditableOptions,
      styleOptions,
      props.onTableRowClick,
      props.withResourcefulActions,
      props.linkToEdit,
      props.showEdit,
      props.showArchive,
      props.showDelete,
      props.showRestore,
      props.customActions,
      props.bottomActionsKeys,
    ]
  );

  return (
    <div data-cy="dataTable" className="relative" aria-busy={isFetching}>
      {isFetching && !isPending && (
        <div
          role="status"
          aria-label={t('loading') as string}
          className="absolute right-2 top-0 z-10 pointer-events-none"
        >
          <Spinner />
        </div>
      )}
      {!props.withoutActions && (
        <Actions
          filter={filter}
          onFilterChange={setFilter}
          optionsMultiSelect={true}
          options={options}
          defaultOptions={defaultOptions}
          defaultCustomFilterOptions={defaultCustomFilterOptions}
          onStatusChange={setStatusIfChanged}
          customFilters={props.customFilters}
          customFilterPlaceholder={props.customFilterPlaceholder}
          onCustomFilterChange={setCustomFilterIfChanged}
          customFilter={customFilter}
          rightSide={
            <>
              {props.rightSide}

              {props.linkToCreate && (
                <Guard
                  type="component"
                  guards={props.linkToCreateGuards || []}
                  component={
                    <Button
                      to={props.linkToCreate}
                      className="shadow-sm"
                      disabled={disabledCreateButton}
                      disableWithoutIcon
                    >
                      {t(`new_${props.resource}`)}
                    </Button>
                  }
                />
              )}
            </>
          }
          beforeFilter={props.beforeFilter}
          withoutStatusFilter={props.withoutStatusFilter}
          beforeFilterInput={beforeFilterInput}
        >
          {Boolean(
            !hideEditableOptions &&
              selectedResources.length &&
              !props.withoutAllBulkActions
          ) && (
            <Dropdown
              label={t('actions')}
              variant="secondary"
              disabled={!selected.length}
              cypressRef="bulkActionsDropdown"
              triggerCypressRef="bulkActionsTrigger"
            >
              {props.customBulkActions &&
                props.customBulkActions.map(
                  (bulkAction: CustomBulkAction<T>, index: number) => (
                    <div key={index}>
                      {bulkAction({
                        selectedIds: selected,
                        selectedResources,
                        setSelected,
                      })}
                    </div>
                  )
                )}

              {props.customBulkActions && showCustomBulkActionDivider && (
                <Divider withoutPadding />
              )}

              {!props.withoutDefaultBulkActions && (
                <DropdownElement
                  onClick={() => {
                    if (onBulkActionCall) {
                      onBulkActionCall(selected, 'archive');
                    } else {
                      bulk('archive');
                    }
                  }}
                  icon={<Icon element={MdArchive} />}
                >
                  {t('archive')}
                </DropdownElement>
              )}

              {!props.withoutDefaultBulkActions && (
                <DropdownElement
                  onClick={() => {
                    if (onDeleteBulkAction) {
                      onDeleteBulkAction(selected);
                    } else if (onBulkActionCall) {
                      onBulkActionCall(selected, 'delete');
                    } else {
                      bulk('delete');
                    }
                  }}
                  icon={<Icon element={MdDelete} />}
                >
                  {t('delete')}
                </DropdownElement>
              )}

              {!props.withoutDefaultBulkActions &&
                (showRestoreBulk
                  ? showRestoreBulk(selectedResources)
                  : showRestoreBulkAction()) && (
                  <DropdownElement
                    onClick={() => {
                      if (onBulkActionCall) {
                        onBulkActionCall(selected, 'restore');
                      } else {
                        bulk('restore');
                      }
                    }}
                    icon={<Icon element={MdRestore} />}
                  >
                    {t('restore')}
                  </DropdownElement>
                )}
            </Dropdown>
          )}
        </Actions>
      )}

      {currentData.length === 0 &&
      !isPending &&
      !isFetching &&
      !isError &&
      emptyState ? (
        emptyState
      ) : (
        <Table
          className={props.className}
          withoutPadding={props.withoutPadding}
          withoutBottomBorder={styleOptions?.withoutBottomBorder}
          withoutTopBorder={styleOptions?.withoutTopBorder}
          withoutLeftBorder={styleOptions?.withoutLeftBorder}
          withoutRightBorder={styleOptions?.withoutRightBorder}
          isDataLoading={isLoading}
          style={props.style}
          resizable={apiEndpoint.pathname}
          withoutBottomRounding={withoutBottomRounding}
          withoutBottomPadding={withoutBottomPadding}
        >
          <Thead
            backgroundColor={styleOptions?.headerBackgroundColor}
            style={styleOptions?.thStyle}
          >
            {!props.withoutActions && !hideEditableOptions && (
              <Th
                className={styleOptions?.thClassName}
                resizable={`${apiEndpoint.pathname}.leftCheckbox`}
                withoutVerticalPadding={styleOptions?.withoutThVerticalPadding}
                textSize={styleOptions?.thTextSize}
                disableUppercase={styleOptions?.disableThUppercase}
                onClick={(event: React.MouseEvent<HTMLTableCellElement>) => {
                  if (
                    (event.target as HTMLElement).closest(
                      'input[type="checkbox"]'
                    )
                  ) {
                    return;
                  }

                  handleAllCheckboxClick();
                }}
              >
                <DataTableCheckbox
                  resource={props.resource}
                  dataLength={currentData.length}
                  onSelectAll={handleAllCheckboxClick}
                />
              </Th>
            )}

            {visibleColumns.map(
              (column) =>
                Boolean(!excludeColumns.includes(column.id)) && (
                  <Th
                    id={column.id}
                    key={column.displayKey}
                    className={styleOptions?.thClassName}
                    isCurrentlyUsed={sortedBy === (column.sortKey ?? column.id)}
                    sortKey={column.sortKey}
                    onColumnClick={(data: ColumnSortPayload) => {
                      setSortedBy(data.field);
                      setSort(data.sort);
                    }}
                    childrenClassName={styleOptions?.thChildrenClassName}
                    textColor={styleOptions?.thTextColor}
                    resizable={column.widthKey}
                    useOnlyCurrentSortDirectionIcon={
                      styleOptions?.useOnlyCurrentSortDirectionIcon
                    }
                    textSize={styleOptions?.thTextSize}
                    disableUppercase={styleOptions?.disableThUppercase}
                    descIcon={styleOptions?.descIcon}
                    ascIcon={styleOptions?.ascIcon}
                  >
                    <div className="flex items-center space-x-3">
                      {dateRangeColumns.some(
                        (dateRangeColumn) =>
                          column.id === dateRangeColumn.column
                      ) && (
                        <DateRangePicker
                          columnId={column.id}
                          startDate={
                            getDateRangeEntryForColumn(column.id)?.startDate ??
                            ''
                          }
                          endDate={
                            getDateRangeEntryForColumn(column.id)?.endDate ?? ''
                          }
                          onDateRangeChange={handleDateRangeChange}
                          onClick={() => handleDateRangeColumnClick(column.id)}
                        />
                      )}

                      {filterColumns?.some(
                        (filterColumn) => column.id === filterColumn.column_id
                      ) && (
                        <FilterColumn
                          selectedValues={filterColumnsValues[column.id] || []}
                          options={
                            filterColumns?.find(
                              (filterColumn) =>
                                filterColumn.column_id === column.id
                            )?.options || []
                          }
                          onChange={(value) =>
                            setFilterColumnsValues((current) => ({
                              ...current,
                              [column.id]: value,
                            }))
                          }
                        />
                      )}
                      <span>{column.label}</span>
                    </div>
                  </Th>
                )
            )}

            {props.withResourcefulActions && !hideEditableOptions && <Th></Th>}
          </Thead>
          <Tbody style={styleOptions?.tBodyStyle}>
            {isPending && !isError && (
              <Tr className="border-b" style={tableBorderStyle}>
                <Td colSpan={100}>
                  <Spinner />
                </Td>
              </Tr>
            )}

            {isError && !isLoading && (
              <Tr className="border-b" style={tableBorderStyle}>
                <Td className="text-center" colSpan={100}>
                  <div
                    role="alert"
                    className="flex items-center justify-center gap-3"
                  >
                    <span>{t('error_refresh_page')}</span>
                    <Button
                      onClick={() => void refetch()}
                      disabled={isFetching}
                    >
                      {t('refresh')}
                    </Button>
                  </div>
                </Td>
              </Tr>
            )}

            {!isPending && !isError && currentData.length === 0 && (
              <Tr className="border-b" style={tableBorderStyle}>
                <Td className={styleOptions?.tdClassName} colSpan={100}>
                  <div className="flex items-center justify-center py-10">
                    <span className="text-sm" style={{ color: colors.$17 }}>
                      {t('no_records_found')}
                    </span>
                  </div>
                </Td>
              </Tr>
            )}

            {currentData.map((resource: any) => (
              <DataTableRow
                key={resource.id}
                resource={resource}
                columns={visibleColumns}
                props={rowProps}
                isSelected={selectedIds.has(resource.id)}
                handleCheckboxClick={handleCheckboxClick}
                bulk={bulk}
              />
            ))}
          </Tbody>

          {props.afterRows && (
            <Tbody>
              <Tr withoutBackgroundColor>
                <Td colSpan={100}>{props.afterRows}</Td>
              </Tr>
            </Tbody>
          )}

          {Boolean(footerColumns.length) &&
            Boolean(currentData?.length) &&
            Boolean(reactSettings.show_table_footer) && (
              <TFooter>
                {!props.withoutActions && !hideEditableOptions && <Th></Th>}

                {visibleColumns.map((column) => {
                  const footerColumn = getFooterColumn(column.column);

                  return (
                    Boolean(!excludeColumns.includes(column.id)) && (
                      <Td
                        key={column.displayKey}
                        customizeTextColor
                        resizable={column.widthKey}
                      >
                        {footerColumn ? (
                          <div className="flex items-center space-x-3">
                            {footerColumn.format(
                              getColumnValues(footerColumn.id),
                              currentData || []
                            ) ?? '-/-'}
                          </div>
                        ) : (
                          <></>
                        )}
                      </Td>
                    )
                  );
                })}

                {props.withResourcefulActions && !hideEditableOptions && (
                  <Th></Th>
                )}
              </TFooter>
            )}
        </Table>
      )}

      {data && !props.withoutPagination && (
        <Pagination
          currentPerPage={perPage}
          currentPage={currentPage}
          onPageChange={setCurrentPage}
          onRowsChange={setPerPage}
          totalPages={
            totalPagesPropPath
              ? get(data, totalPagesPropPath)
              : data.data.meta.pagination.total_pages
          }
          totalRecords={
            totalRecordsPropPath
              ? get(data, totalRecordsPropPath)
              : data.data.meta.pagination.total
          }
          pagination={data.data.meta?.pagination}
        />
      )}
    </div>
  );
}

type RowOptions = Pick<
  Props<any>,
  | 'resource'
  | 'withoutActions'
  | 'hideEditableOptions'
  | 'styleOptions'
  | 'onTableRowClick'
  | 'withResourcefulActions'
  | 'linkToEdit'
  | 'showEdit'
  | 'showArchive'
  | 'showDelete'
  | 'showRestore'
  | 'customActions'
  | 'bottomActionsKeys'
>;

const DataTableRow = memo(function DataTableRow({
  resource,
  columns,
  props,
  isSelected,
  handleCheckboxClick,
  bulk,
}: {
  resource: any;
  columns: (DataTableColumns[number] & {
    sourceIndex: number;
    displayKey: string;
    widthKey: string;
  })[];
  props: RowOptions;
  isSelected: boolean;
  handleCheckboxClick: (id: string) => void;
  bulk: (action: 'archive' | 'restore' | 'delete', id?: string) => void;
}) {
  const [t] = useTranslation();
  const colors = useColorScheme();
  const { hideEditableOptions, styleOptions, bottomActionsKeys = [] } = props;
  const renderActions = () => {
    const customActions =
      (props.customActions as ResourceAction<any>[] | undefined)?.map(
        (action) => action(resource)
      ) ?? [];
    const topActions = customActions.filter(
      (action) => !bottomActionsKeys.includes(action?.key || '')
    );
    const bottomActions = customActions.filter((action) =>
      bottomActionsKeys.includes(action?.key || '')
    );
    const items = (
      <>
        {props.linkToEdit &&
          (props.showEdit?.(resource) || !props.showEdit) && (
            <DropdownElement
              to={route(props.linkToEdit, {
                id: resource?.id,
              })}
              icon={<Icon element={MdEdit} />}
            >
              {t('edit')}
            </DropdownElement>
          )}

        {props.linkToEdit &&
          customActions.some(React.isValidElement) &&
          (props.showEdit?.(resource) || !props.showEdit) && (
            <Divider withoutPadding />
          )}

        {topActions.map((action, index) => (
          <div key={action?.key ?? index}>{action}</div>
        ))}

        {props.customActions &&
          (props.showRestore?.(resource) || !props.showRestore) && (
            <Divider withoutPadding />
          )}

        {resource?.archived_at === 0 &&
          (props.showArchive?.(resource) || !props.showArchive) && (
            <DropdownElement
              onClick={() => bulk('archive', resource.id)}
              icon={<Icon element={MdArchive} />}
            >
              {t('archive')}
            </DropdownElement>
          )}

        {resource?.archived_at > 0 &&
          (props.showRestore?.(resource) || !props.showRestore) && (
            <DropdownElement
              onClick={() => bulk('restore', resource.id)}
              icon={<Icon element={MdRestore} />}
            >
              {t('restore')}
            </DropdownElement>
          )}

        {!resource?.is_deleted &&
          (props.showDelete?.(resource) || !props.showDelete) && (
            <DropdownElement
              onClick={() => bulk('delete', resource.id)}
              icon={<Icon element={MdDelete} />}
            >
              {t('delete')}
            </DropdownElement>
          )}

        {bottomActions.map((action, index) => (
          <div key={action?.key ?? index}>{action}</div>
        ))}
      </>
    );
    return React.Children.toArray(items.props.children);
  };
  return (
    <Tr
      className="border-b table-row"
      style={{
        borderColor: colors.$20,
        backgroundColor: isSelected ? colors.$7 : undefined,
      }}
      withoutBackgroundColor
      row-id={resource.id}
      aria-selected={isSelected}
    >
      {!props.withoutActions && !hideEditableOptions && (
        <Td
          className="cursor-pointer"
          onClick={(event: React.MouseEvent<HTMLTableCellElement>) => {
            if (
              (event.target as HTMLElement).closest('input[type="checkbox"]')
            ) {
              return;
            }

            handleCheckboxClick(resource.id);
          }}
        >
          <DataTableCheckbox
            resourceId={resource.id}
            resource={props.resource}
            onToggle={handleCheckboxClick}
          />
        </Td>
      )}

      {columns.map((column) => (
        <Td
          key={column.displayKey}
          className={classNames(
            {
              'cursor-pointer': column.sourceIndex < 3,
              'py-4': hideEditableOptions,
            },
            styleOptions?.tdClassName
          )}
          onClick={(event: React.MouseEvent<HTMLTableCellElement>) => {
            if (column.sourceIndex < 3) {
              if (
                (event.target as HTMLElement).closest(
                  'a, button, input, select, textarea, [role="button"]'
                )
              ) {
                return;
              }

              props.onTableRowClick
                ? props.onTableRowClick(resource)
                : document.getElementById(resource.id)?.click();
            }
          }}
          withoutPadding={styleOptions?.withoutTdPadding}
          resizable={column.widthKey}
        >
          {column.format
            ? column.format(resource[column.id], resource)
            : resource[column.id]}
        </Td>
      ))}

      {props.withResourcefulActions && !hideEditableOptions && (
        <Td>
          <Dropdown
            label={t('actions')}
            variant="secondary"
            renderItems={renderActions}
          />
        </Td>
      )}
    </Tr>
  );
});
