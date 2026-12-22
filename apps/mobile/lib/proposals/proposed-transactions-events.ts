import { DeviceEventEmitter } from 'react-native';

export const PROPOSED_TRANSACTIONS_CHANGED = 'moni:proposed_transactions_changed';

export function emitProposedTransactionsChanged(): void {
  DeviceEventEmitter.emit(PROPOSED_TRANSACTIONS_CHANGED);
}
