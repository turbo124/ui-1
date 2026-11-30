import { configureStore } from '@reduxjs/toolkit';
import { createElement } from 'react';
import { Provider } from 'react-redux';
import { act, create } from 'react-test-renderer';
import { expect, test } from 'vitest';
import { useGetCurrentCompanyUser } from '$app/common/hooks/useCurrentCompanyUser';

test('the live company-user reader observes account switches and logout after unmount', () => {
  const companyA = { company: { id: 'a' }, user: { id: 'user-a' } };
  const companyB = { company: { id: 'b' }, user: { id: 'user-b' } };
  const store = configureStore({
    reducer: (
      state = { companyUsers: { api: [companyA, companyB], currentIndex: 0 } },
      action
    ) => {
      if (action.type === 'switch')
        return { companyUsers: { ...state.companyUsers, currentIndex: 1 } };
      if (action.type === 'logout')
        return { companyUsers: { api: [], currentIndex: 0 } };
      return state;
    },
  });
  let getCurrent!: ReturnType<typeof useGetCurrentCompanyUser>;
  function Harness() {
    getCurrent = useGetCurrentCompanyUser();
    return null;
  }
  let renderer!: ReturnType<typeof create>;
  act(() => {
    renderer = create(
      createElement(Provider, { store, children: createElement(Harness) })
    );
  });
  const captured = getCurrent;
  expect(captured()).toBe(companyA);
  act(() => renderer.unmount());
  store.dispatch({ type: 'switch' });
  expect(captured()).toBe(companyB);
  store.dispatch({ type: 'logout' });
  expect(captured()).toBeUndefined();
});
