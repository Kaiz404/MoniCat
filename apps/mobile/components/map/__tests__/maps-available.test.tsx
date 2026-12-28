import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { getOpenSheet } from '@/lib/sheet/sheet-store';
import MapScreen from '@/app/map';
import PlaceScreen from '@/app/place/[id]';

const mockNative: { hasGoogleMapsKey?: () => boolean } = {};

jest.mock('@/modules/moni-android-apps', () => ({
  __esModule: true,
  get default() {
    return mockNative;
  },
}));
jest.mock('react-native-maps', () => {
  const { Text } = jest.requireActual('react-native');
  function MockMapView({ children }: { children?: ReactNode }) {
    return (
      <>
        <Text>Google map</Text>
        {children}
      </>
    );
  }
  return {
    __esModule: true,
    PROVIDER_GOOGLE: 'google',
    default: MockMapView,
    Marker: jest.requireActual('react-native').View,
  };
});
jest.mock('expo-location', () => ({
  useForegroundPermissions: () => [
    { status: 'granted', granted: true },
    jest.fn(),
    jest.fn(),
  ],
  PermissionStatus: { DENIED: 'denied' },
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: () => ({ id: mockPlaceId() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('uniwind', () => ({
  useCSSVariable: (names: string[]) => names.map(() => undefined),
  useUniwind: () => ({ theme: 'light' }),
  withUniwind: <T,>(component: T) => component,
}));
jest.mock('@/lib/auth/auth-context', () => ({
  useAuth: () => ({ user: { id: 'kai' } }),
}));
jest.mock('@/lib/supabase/merchant-aliases', () => ({
  listMerchantAliases: () => [],
}));
jest.mock('@/lib/store/load-state', () => ({
  useLoadState: () => 'ready',
}));
jest.mock('@/components/map/use-places', () => ({
  ...jest.requireActual('@/components/map/use-places'),
  usePlaceSources: () => ({
    userId: 'kai',
    currency: 'MYR',
    transactions: [
      mockTransaction,
      { ...mockTransaction, id: 'pay', type: 'income', amountMinor: 5000, locationName: 'Office', locationLatitude: 3.18 },
    ],
    categories: [],
    wallets: [],
    lookups: {
      categoriesById: {},
      walletNames: { maybank: 'Maybank' },
    },
    categoryLook: () => ({
      name: 'Food & Dining',
      icon: 'food',
      color: null,
    }),
  }),
}));

const mockTransaction = {
  id: 'lunch',
  userId: 'kai',
  walletId: 'maybank',
  amountMinor: 1820,
  currency: 'MYR',
  type: 'expense',
  analysisExcluded: false,
  debtActivityId: null,
  categoryId: null,
  transferToWalletId: null,
  linkedTransactionId: null,
  description: null,
  merchant: 'Mamak Ali',
  notes: null,
  transactionDate: new Date().toISOString(),
  locationLatitude: 3.13,
  locationLongitude: 101.67,
  locationName: 'Bangsar',
  autoAdded: false,
  balanceCorrection: false,
  createdAt: new Date().toISOString(),
};

function mockPlaceId(): string {
  const { groupPlaces } = jest.requireActual('@repo/core');
  const { deviceCalendar } = jest.requireActual(
    '@/lib/dates/device-calendar',
  );
  return groupPlaces(
    [mockTransaction],
    { currency: 'MYR' },
    deviceCalendar,
  )[0].id;
}

describe('the map when the installed build has no Google Maps key', () => {
  it('shows Map unavailable and still lists the places, with no map to crash and no Fit button', async () => {
    mockNative.hasGoogleMapsKey = () => false;
    await render(<MapScreen />);

    expect(screen.getByText('Map unavailable')).toBeTruthy();
    expect(screen.queryByText('Google map')).toBeNull();
    expect(screen.queryByTestId('map.places.fit')).toBeNull();
    expect(screen.getAllByText('Bangsar').length).toBeGreaterThan(0);
  });

  it('draws the map and the Fit button when the build has a key', async () => {
    mockNative.hasGoogleMapsKey = () => true;
    await render(<MapScreen />);

    expect(screen.getByText('Google map')).toBeTruthy();
    expect(screen.getByTestId('map.places.fit')).toBeTruthy();
    expect(screen.queryByText('Map unavailable')).toBeNull();
  });

  it('updates markers, the total and selection together, including no matches', async () => {
    mockNative.hasGoogleMapsKey = () => true;
    await render(<MapScreen />);
    const choose = async (kind: 'income' | 'transfer') => {
      await fireEvent.press(screen.getByTestId('activity.filter.type'));
      const sheet = getOpenSheet();
      if (sheet?.kind !== 'activityKind') throw new Error('Missing type picker');
      await act(async () => sheet.settle(kind));
    };
    expect(screen.getByLabelText('Bangsar, RM18.20')).toBeTruthy();
    expect(screen.getByText('RM68.20 at 2 places')).toBeTruthy();
    await choose('income');
    expect(screen.queryByLabelText('Bangsar, RM18.20')).toBeNull();
    expect(screen.getByLabelText('Office, RM50.00')).toBeTruthy();
    expect(screen.getByLabelText('Selected place, Office, RM50.00')).toBeTruthy();
    expect(screen.getByText('RM50.00 at 1 place')).toBeTruthy();
    await choose('transfer');
    expect(screen.queryByLabelText('Office, RM50.00')).toBeNull();
    expect(screen.queryByTestId('map.place-card.open')).toBeNull();
    expect(screen.getByText('No places match these filters.')).toBeTruthy();
  });

  it('keeps the map on a build older than the check, which cannot answer', async () => {
    delete mockNative.hasGoogleMapsKey;
    await render(<MapScreen />);

    expect(screen.getByText('Google map')).toBeTruthy();
    expect(screen.queryByText('Map unavailable')).toBeNull();
  });

  it('opens a place with its spending and no map', async () => {
    mockNative.hasGoogleMapsKey = () => false;
    await render(<PlaceScreen />);

    expect(screen.queryByText('Google map')).toBeNull();
    expect(screen.getByText('Bangsar')).toBeTruthy();
    expect(screen.getByText('Payments')).toBeTruthy();
  });

  it('opens a place on its map when the build has a key', async () => {
    mockNative.hasGoogleMapsKey = () => true;
    await render(<PlaceScreen />);

    expect(screen.getByText('Google map')).toBeTruthy();
  });
});
