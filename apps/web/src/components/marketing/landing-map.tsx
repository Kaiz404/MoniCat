import { CategoryGlyph } from '@/components/ledger/glyph';
import { MapPlaces, type MapPlace } from './map-places';
import { Moment, ReplayButton } from './moment';
import { LandingH2 } from './parts';
import './map.css';

const PLACES: readonly (Omit<MapPlace, 'pinGlyph' | 'rowGlyph'> & { icon: string })[] = [
  { name: 'Bangsar', meta: '6 visits for Groceries, Food', amount: 'RM293.80', pinAmount: 'RM293', icon: 'cart', tone: 'mint', x: 401.8, y: 286.4 },
  { name: 'Mid Valley', meta: '4 visits for Shopping, Food +2', amount: 'RM241.10', pinAmount: 'RM241', icon: 'shopping', tone: 'peach', x: 447.3, y: 377.7 },
  { name: 'Home, Bangsar South', meta: '3 visits for Food', amount: 'RM106.10', pinAmount: 'RM106', icon: 'silverware-fork-knife', tone: 'coral', x: 361.3, y: 426.2 },
  { name: 'SS2, Petaling Jaya', meta: '2 visits for Groceries, Food', amount: 'RM74.00', pinAmount: 'RM74', icon: 'cart', tone: 'mint', x: 44.1, y: 368.7 },
  { name: 'TTDI', meta: '1 visit for Transport', amount: 'RM60.00', pinAmount: 'RM60', icon: 'car', tone: 'sky', x: 92.6, y: 216.5 },
];

export function LandingMap() {
  return (
    <section id="map" aria-labelledby="map-h" className="lp-sec mp-sec">
      <div className="mp-head">
        <LandingH2 id="map-h">See where the money went.</LandingH2>
        <p className="lp-body">Payments with a place land on the map. Point at a place to light its pin.</p>
      </div>
      <Moment className="mp-moment">
        <MapPlaces
          places={PLACES.map(({ icon, ...place }) => ({
            ...place,
            pinGlyph: <CategoryGlyph name={icon} onColour size={15} />,
            rowGlyph: <CategoryGlyph name={icon} onColour size={20} />,
          }))}
        />
        <ReplayButton label="Replay the map" />
      </Moment>
    </section>
  );
}
