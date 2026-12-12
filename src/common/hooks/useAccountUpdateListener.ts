import { useDispatch } from 'react-redux';
import type { Account } from '../interfaces/account';
import { useSocketEvent } from '../queries/sockets';
import { updateAccount } from '../stores/slices/company-users';
import { useCurrentAccount } from './useCurrentAccount';

// The backend broadcasts the complete API account representation after commit.
export function useAccountUpdateListener() {
  const dispatch = useDispatch();
  const account = useCurrentAccount();

  useSocketEvent<{ account: Account }>({
    on: 'App\\Events\\Account\\AccountWasUpdated',
    callback: ({ data }) => {
      if (
        account?.id &&
        data?.account?.id === account.id &&
        Number.isFinite(data.account.updated_at)
      ) {
        dispatch(updateAccount(data.account));
      }
    },
  });
}
