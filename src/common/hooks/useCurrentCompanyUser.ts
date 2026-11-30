/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useCallback } from 'react';
import { useSelector, useStore } from 'react-redux';
import { CompanyUser } from '$app/common/interfaces/company-user';
import { RootState } from '$app/common/stores/store';

export function useCurrentCompanyUser(): CompanyUser | undefined {
  return useSelector(
    (state: RootState) =>
      state.companyUsers.api[state.companyUsers.currentIndex]
  );
}

// Read at write time: unmount cleanup can run after the account has changed,
// without this component receiving another render first.
export function useGetCurrentCompanyUser() {
  const store = useStore<RootState>();
  return useCallback(() => {
    const state = store.getState();
    return state.companyUsers.api[state.companyUsers.currentIndex] as
      | CompanyUser
      | undefined;
  }, [store]);
}
