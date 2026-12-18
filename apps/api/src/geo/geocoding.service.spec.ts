import { toPlace } from './geocoding.service.js';

describe('toPlace', () => {
  it('uses the street as name when Photon gives none', () => {
    const place = toPlace({
      geometry: { coordinates: [-80.19, 25.77] },
      properties: { osm_id: 1, osm_type: 'N', street: 'Ocean Drive', housenumber: '1200', city: 'Miami Beach', country: 'United States' },
    });
    expect(place).toEqual({
      id: 'N1',
      name: '1200 Ocean Drive',
      label: 'Miami Beach, United States',
      type: 'place',
      lon: -80.19,
      lat: 25.77,
    });
  });
});
