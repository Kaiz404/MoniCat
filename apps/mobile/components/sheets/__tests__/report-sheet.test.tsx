import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ReportSheet } from '@/components/sheets/report-sheet';

const mockSend = jest.fn();
const mockPick = jest.fn();
jest.mock('@repo/data', () => ({ sendReport: (...args: unknown[]) => mockSend(...args) }));
jest.mock('uniwind', () => ({
  useCSSVariable: (names: string[]) => names.map(() => undefined),
  useUniwind: () => ({ theme: 'light' }),
  withUniwind: <T,>(component: T) => component,
}));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated/mock'),
  useReducedMotion: () => false,
  useAnimatedKeyboard: () => ({
    height: { get: () => 0 },
    state: { get: () => 0 },
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({ usePathname: () => '/profile' }));
jest.mock('@/lib/supabase/client', () => ({ supabase: {} }));
jest.mock('@/lib/reports/context', () => ({ gatherReportContext: async () => ({}) }));
jest.mock('@/lib/reports/photos', () => ({
  pickReportPhotos: (room: number) => mockPick(room),
  readReportPhoto: async ({ id }: { id: string }) => ({ id, jpeg: new Uint8Array([1]) }),
}));
jest.mock('@/components/capture/receipt-photo', () => ({ ReceiptViewer: () => null }));

const photo = (id: string) => ({ id, uri: `file:///${id}.jpg`, width: 1080, height: 2400 });
const press = (id: string) => act(async () => void (await fireEvent.press(screen.getByTestId(id))));
const show = async (onSent = jest.fn()) => {
  await render(
    <ReportSheet
      open
      onDismiss={jest.fn()}
      onExited={jest.fn()}
      request={{ kind: 'report', subject: { kind: 'problem' } }}
      onSent={onSent}
    />,
  );
  return onSent;
};

beforeEach(() => jest.clearAllMocks());

it('adds photos up to four, removes one, and sends the rest with the words', async () => {
  mockSend.mockResolvedValue({ kind: 'sent' });
  const onSent = await show();
  mockPick.mockResolvedValueOnce([photo('a'), photo('b')]);
  await press('sheet.report.add-photos');
  mockPick.mockResolvedValueOnce([photo('c'), photo('d')]);
  await press('sheet.report.add-photos');
  expect(mockPick.mock.calls).toEqual([[4], [2]]);
  expect(screen.queryByTestId('sheet.report.add-photos')).toBeNull();

  await press('sheet.report.photo.1.remove');
  expect(screen.getByTestId('sheet.report.add-photos')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('sheet.report.message'), 'Map is gone');
  await press('sheet.report.send');

  expect(mockSend.mock.calls[0][1]).toMatchObject({ kind: 'problem', message: 'Map is gone' });
  expect(mockSend.mock.calls[0][2].map((each: { id: string }) => each.id)).toEqual(['a', 'c', 'd']);
  expect(onSent).toHaveBeenCalled();
});

it('keeps the words and photos when it could not be sent', async () => {
  mockSend.mockResolvedValue({ kind: 'offline' });
  const onSent = await show();
  mockPick.mockResolvedValueOnce([photo('a')]);
  await press('sheet.report.add-photos');
  await fireEvent.changeText(screen.getByTestId('sheet.report.message'), 'Map is gone');
  await press('sheet.report.send');
  expect(onSent).not.toHaveBeenCalled();
  expect(screen.getByTestId('sheet.report.photo.0')).toBeTruthy();
  expect(screen.getByText("Couldn't reach MoniCat. Check your connection and try again.")).toBeTruthy();
});
