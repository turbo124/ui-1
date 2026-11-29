import { atom, useAtomValue } from 'jotai';
import mitt from 'mitt';
import { useEffect } from 'react';
import type { useDataTablePreferences as Preferences } from '$app/common/hooks/useDataTablePreferences';

export const emitter = mitt();
export const sessionAtom = atom({
  company: { id: 'company-a' },
  user: { id: 'user-a', permissions: 'view_invoice,edit_invoice' },
  permissions: 'view_invoice,edit_invoice',
});
export const useCurrentCompanyUser = () => useAtomValue(sessionAtom);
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
const settings = { show_table_footer: false };
export const useReactSettings = () => settings;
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
export const useDataTablePreferences = (
  params: Parameters<typeof Preferences>[0]
) => {
  useEffect(() => params.setArePreferencesApplied(true), []);
  return { handleUpdateTableFilters() {} };
};
export const useDataTableUtilities = () => ({
  defaultOptions: [],
  defaultCustomFilterOptions: [],
  handleChangingCustomFilters() {},
});
export const request = async (
  method: string,
  url: string,
  payload?: unknown,
  options?: { signal?: AbortSignal }
) => {
  const response = await fetch(url, {
    method,
    signal: options?.signal,
    ...(method !== 'GET' && { body: JSON.stringify(payload) }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  requestTimings.resolvedAt = performance.now();
  return { data };
};

export const requestTimings = { resolvedAt: 0 };
