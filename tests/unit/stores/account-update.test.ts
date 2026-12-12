import { describe, expect, test, vi } from 'vitest';
import type { Account } from '../../../src/common/interfaces/account';

vi.mock('$app/common/helpers/company-session', () => ({
  currentIndexValue: () => null,
}));

import {
  companyUserSlice,
  updateAccount,
} from '../../../src/common/stores/slices/company-users';

const account = { id: 'account-1', plan: 'free', updated_at: 10 } as Account;
const upgraded = { ...account, plan: 'pro', updated_at: 20 };

function initialState() {
  return {
    currentIndex: 0,
    api: [
      { account, company: { name: 'Saved company' } },
      { account, company: { name: 'Second company' } },
      { account: { ...account, id: 'other-account' }, company: {} },
    ],
    changes: { company: { name: 'Unsaved company edit' } },
  };
}

describe('account socket updates', () => {
  test('updates matching accounts and preserves company records and drafts', () => {
    const before = initialState();
    const after = companyUserSlice.reducer(before, updateAccount(upgraded));

    expect(after.api[0].account).toEqual(upgraded);
    expect(after.api[1].account).toEqual(upgraded);
    expect(after.api[2]).toBe(before.api[2]);
    expect(after.api[0].company).toBe(before.api[0].company);
    expect(after.api[1].company).toBe(before.api[1].company);
    expect(after.changes).toBe(before.changes);
    expect(after.currentIndex).toBe(before.currentIndex);
  });

  test('ignores older events after an upgrade', () => {
    const before = companyUserSlice.reducer(initialState(), updateAccount(upgraded));
    expect(companyUserSlice.reducer(before, updateAccount(account))).toBe(before);
  });

  test('allows updates within the same timestamp and tolerates duplicate delivery', () => {
    const newer = { ...upgraded, plan: 'enterprise' };
    let state = companyUserSlice.reducer(initialState(), updateAccount(upgraded));
    state = companyUserSlice.reducer(state, updateAccount(newer));
    state = companyUserSlice.reducer(state, updateAccount(newer));
    expect(state.api[0].account).toEqual(newer);
    expect(state.changes.company.name).toBe('Unsaved company edit');
  });

  test('does not add accounts absent from the session', () => {
    const before = initialState();
    expect(companyUserSlice.reducer(before, updateAccount({ ...upgraded, id: 'unknown' }))).toBe(before);
  });
});
