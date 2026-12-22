import { AppState } from 'react-native';

export const LEAVE_MS = 3_000;

/** Call before opening the page. Resolves after `LEAVE_MS` if Moni never leaves, so no listener waits for a later trip out. */
export function backInMoni(): Promise<void> {
  return new Promise((resolve) => {
    let left = false;
    const done = () => {
      subscription.remove();
      clearTimeout(timer);
      resolve();
    };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') left = true;
      else if (left) done();
    });
    const timer = setTimeout(() => {
      if (!left) done();
    }, LEAVE_MS);
  });
}
