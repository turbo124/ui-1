// Socket transport is outside this fixture; Notifications still renders its
// production labels and permission checks from the real notifications atom.
import { atom } from 'jotai';
export const pusherAtom = atom(null);
export const connectionsAtom = atom([]);
export const useSockets = () => null;
export const useCleanupConnections = () => undefined;
