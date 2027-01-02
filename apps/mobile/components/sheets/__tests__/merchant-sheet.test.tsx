import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { MerchantSheet } from '@/components/sheets/merchant-sheet';
import type { SheetKindProps } from '@/components/ui/sheet/sheet';

jest.mock('uniwind', () => ({
  useCSSVariable: (names: string[]) => names.map(() => undefined),
  useUniwind: () => ({ theme: 'light' }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 48, bottom: 24, left: 0, right: 0 }),
}));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated/mock'),
  useReducedMotion: () => false,
  useAnimatedKeyboard: () => ({ height: { get: () => 0 }, state: { get: () => 0 } }),
}));
jest.mock('@/lib/finance/projection', () => ({
  financeProjection$: { categoriesById: { get: () => ({}) } },
}));

const onPick = jest.fn();
const CHOICES = [
  { id: 'facebook', name: 'Facebook', payments: 14, categoryId: null },
  { id: 'google', name: 'Google', payments: 1, categoryId: null },
  { id: 'new one', name: 'New One', payments: 0, categoryId: null },
];
type Request = SheetKindProps<'merchant'>['request'];

const open = (request: Partial<Request> = {}) =>
  render(
    <MerchantSheet
      open
      onDismiss={jest.fn()}
      onExited={jest.fn()}
      onPick={onPick}
      request={{ kind: 'merchant', type: 'expense', choices: CHOICES, selectedId: 'facebook', always: null, ...request } as Request}
    />,
  );
const press = async (id: string) => {
  await fireEvent.press(screen.getByTestId(`sheet.merchant.${id}`));
  await act(async () => {});
};
const search = (text: string) => fireEvent.changeText(screen.getByTestId('sheet.merchant.search'), text);

beforeEach(() => onPick.mockClear());

describe('MerchantSheet', () => {
  it('lists merchants with how many payments each has', async () => {
    await open();
    expect(screen.getByRole('header', { name: 'Who did you pay?' })).toBeTruthy();
    expect(screen.getByLabelText('Facebook, 14 payments').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByLabelText('Google, 1 payment')).toBeTruthy();
    expect(screen.getByLabelText('New One')).toBeTruthy();
  });

  it('closes on a pick when there is nothing else to set', async () => {
    await open();
    expect(screen.queryByTestId('sheet.merchant.done')).toBeNull();
    await press('google');
    expect(onPick).toHaveBeenCalledWith({ name: 'Google', always: false });
  });

  it('adds the name typed, and offers none that is there already', async () => {
    await open();
    await search('google');
    expect(screen.queryByTestId('sheet.merchant.new')).toBeNull();
    await search(' Foodpanda ');
    expect(screen.getByLabelText('Add “Foodpanda”')).toBeTruthy();
    await press('new');
    expect(onPick).toHaveBeenCalledWith({ name: 'Foodpanda', always: false });
  });

  it('takes the merchant off, only when there is one', async () => {
    await open();
    await press('none');
    expect(onPick).toHaveBeenCalledWith({ name: null, always: false });
    await screen.unmount();
    await open({ selectedId: null });
    expect(screen.queryByTestId('sheet.merchant.none')).toBeNull();
  });

  it('waits for Done beside Always, and hands back the switch as it was left', async () => {
    await open({ always: { code: 'FACEBK', on: true } });
    await press('google');
    expect(onPick).not.toHaveBeenCalled();
    await press('always');
    await press('done');
    expect(onPick).toHaveBeenCalledWith({ name: 'Google', always: false });
  });

  it('keeps an added name as the pick until Done', async () => {
    await open({ always: { code: 'FACEBK', on: true } });
    await search('Meta');
    await press('new');
    expect(screen.getByTestId('sheet.merchant.added').props.accessibilityState).toMatchObject({ selected: true });
    await press('done');
    expect(onPick).toHaveBeenCalledWith({ name: 'Meta', always: true });
  });
});
