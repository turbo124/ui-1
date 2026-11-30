import { atom, createStore, useAtomValue, useSetAtom } from 'jotai';
import { cloneDeep, set } from 'lodash';
import mitt from 'mitt';
import type { ReactSettings } from '$app/common/hooks/useReactSettings';

export const emitter = mitt();
export const currentToken = () =>
  sessionStorage.getItem('fixtureCurrentToken') ?? 'fixture-token';
export const fixtureStore = createStore();
export const sessionAtom = atom({
  company: { id: 'company-a' },
  user: { id: 'user-a', permissions: 'view_invoice,edit_invoice' },
  permissions: 'view_invoice,edit_invoice',
});
export const useCurrentCompanyUser = () => useAtomValue(sessionAtom);
export const useGetCurrentCompanyUser = () => () =>
  fixtureStore.get(sessionAtom);
export const useCurrentCompany = () => useAtomValue(sessionAtom).company;
export const useCurrentUser = () => useAtomValue(sessionAtom).user;
export const useColorScheme = () => ({
  $1: '#fff',
  $2: '#fafafa',
  $3: '#222',
  $7: '#eef',
  $17: '#555',
  $19: '#ddd',
  $20: '#ddd',
  $24: '#ddd',
});
export const useAccentColor = () => '#2244aa';
export const hexToRGB = () => ({
  red: 34,
  green: 68,
  blue: 170,
  hex: '#2244aa',
});
export const isColorLight = () => false;
export const useAdjustColorDarkness = () => (value: string) => value;
const params = new URLSearchParams(window.location.search);
const defaultSettings: Partial<ReactSettings> = {
  show_table_footer: params.has('duplicates'),
  persist_table_filters: params.get('persist') !== '0',
  ...(params.has('savedSort') && {
    table_filters: {
      invoices: {
        sort: 'field1|desc',
        status: ['active'],
        perPage: '10',
        customFilter: [],
      },
    },
  }),
};
export const reactSettingsAtom = atom<Partial<ReactSettings> | null>(
  defaultSettings
);
export const preferenceSaves: { property: string; value: unknown }[] = [];
export const useReactSettings = () =>
  useAtomValue(reactSettingsAtom) ?? defaultSettings;
export function useUpdateReactSettings() {
  const update = useSetAtom(reactSettingsAtom);
  return (property: string, value: unknown) =>
    update((current) =>
      current ? set(cloneDeep(current), property, value) : current
    );
}
export function useSaveReactSettings() {
  const update = useUpdateReactSettings();
  return (property: string, value: unknown) => {
    preferenceSaves.push({ property, value });
    update(property, value);
    return Promise.resolve();
  };
}
export const endpoint = (value: string) =>
  new URL(value, window.location.origin).href;
export const docuNinjaEndpoint = endpoint;
export const isProduction = () => false;
export const getEntityState = () => 'active';
export const toast = { processing() {}, success() {}, error() {} };
export const refetchByUrl = () => {};
export const preventLeavingPageAtom = atom({ prevent: false });
export const usePreventNavigation =
  () =>
  ({ fn }: { fn?: () => void }) =>
    fn?.();
export const request = async (
  method: string,
  url: string,
  payload?: unknown,
  options?: { signal?: AbortSignal; headers?: Record<string, string> }
) => {
  const response = await fetch(url, {
    method,
    signal: options?.signal,
    headers: options?.headers,
    ...(method !== 'GET' && { body: JSON.stringify(payload) }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  requestTimings.resolvedAt = performance.now();
  return { data };
};

export const requestTimings = { resolvedAt: 0 };
