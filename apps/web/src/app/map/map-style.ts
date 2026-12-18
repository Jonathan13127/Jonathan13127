import type {
  DataDrivenPropertyValueSpecification,
  ExpressionSpecification,
  StyleSpecification,
} from 'maplibre-gl';
import { PALETTE as C } from './map-palette';

/** OpenMapTiles vector tiles and glyphs from OpenFreeMap (free, no API key). */
const TILES_URL = 'https://tiles.openfreemap.org/planet';
const GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
/** Public terrain tiles (AWS Open Data), used for the shaded relief. */
const TERRAIN_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

const FONT_BOLD = ['Noto Sans Bold'];
const FONT_REGULAR = ['Noto Sans Regular'];
const FONT_ITALIC = ['Noto Sans Italic'];

const NAME: ExpressionSpecification = ['coalesce', ['get', 'name:fr'], ['get', 'name:latin'], ['get', 'name']];

/** Exponential zoom ramp: [zoom, value, zoom, value, ...]. */
function ramp(...stops: number[]): ExpressionSpecification {
  return ['interpolate', ['exponential', 1.5], ['zoom'], ...stops] as ExpressionSpecification;
}

/** Road width per class, from the overview zoom to street level. */
function roadWidth(scale = 1): DataDrivenPropertyValueSpecification<number> {
  const w = (z: number, motorway: number, primary: number, secondary: number, minor: number) =>
    [z, ['match', ['get', 'class'], ['motorway', 'trunk'], motorway * scale, 'primary', primary * scale, ['secondary', 'tertiary'], secondary * scale, minor * scale]];
  return ['interpolate', ['exponential', 1.5], ['zoom'],
    ...w(5, 0.5, 0, 0, 0),
    ...w(8, 1, 0.4, 0, 0),
    ...w(11, 1.6, 1, 0.5, 0),
    ...w(12, 2, 1.3, 0.8, 0.4),
    ...w(14, 4.5, 3.2, 2.2, 1.2),
    ...w(18, 22, 16, 12, 8),
  ] as DataDrivenPropertyValueSpecification<number>;
}

const URBAN_CLASSES = [
  'residential', 'suburb', 'neighbourhood', 'quarter', 'commercial', 'retail', 'industrial',
  'railway', 'garages', 'school', 'university', 'college', 'hospital', 'kindergarten', 'library',
  'military', 'quarry', 'theme_park', 'zoo', 'bus_station',
];

const labelPaint = {
  'text-color': C.road,
  'text-halo-color': C.ink,
  'text-halo-width': 1.4,
  'text-halo-blur': 0.4,
};

export function buildMapStyle(): StyleSpecification {
  return {
    version: 8,
    name: 'waypoint-day',
    glyphs: GLYPHS_URL,
    sources: {
      omt: { type: 'vector', url: TILES_URL, attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' },
      terrain: {
        type: 'raster-dem',
        tiles: [TERRAIN_URL],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 14,
        attribution: 'Relief : <a href="https://registry.opendata.aws/terrain-tiles/">AWS Terrain Tiles</a>',
      },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': C.land } },

      // Ground cover
      {
        id: 'landcover-wood', type: 'fill', source: 'omt', 'source-layer': 'landcover',
        filter: ['==', ['get', 'class'], 'wood'],
        paint: { 'fill-color': C.hillShadow, 'fill-opacity': 0.7 },
      },
      {
        id: 'landcover-farmland', type: 'fill', source: 'omt', 'source-layer': 'landcover',
        filter: ['any', ['==', ['get', 'class'], 'farmland'], ['==', ['get', 'subclass'], 'golf_course']],
        paint: { 'fill-color': C.farmland },
      },
      {
        id: 'landcover-grass', type: 'fill', source: 'omt', 'source-layer': 'landcover',
        filter: ['all', ['match', ['get', 'class'], ['grass', 'wetland'], true, false], ['!=', ['get', 'subclass'], 'golf_course']],
        paint: { 'fill-color': C.vegetationLight, 'fill-opacity': 0.55 },
      },
      {
        id: 'landuse-urban', type: 'fill', source: 'omt', 'source-layer': 'landuse',
        filter: ['match', ['get', 'class'], URBAN_CLASSES, true, false],
        paint: { 'fill-color': C.urban, 'fill-opacity': ramp(5, 0.6, 10, 1) },
      },
      {
        id: 'landuse-green', type: 'fill', source: 'omt', 'source-layer': 'landuse',
        filter: ['match', ['get', 'class'], ['cemetery', 'pitch', 'park', 'playground'], true, false],
        paint: { 'fill-color': C.vegetationLight },
      },
      {
        id: 'landuse-stadium', type: 'fill', source: 'omt', 'source-layer': 'landuse',
        filter: ['==', ['get', 'class'], 'stadium'],
        paint: { 'fill-color': C.urbanLight },
      },
      {
        id: 'landcover-sand', type: 'fill', source: 'omt', 'source-layer': 'landcover',
        filter: ['==', ['get', 'class'], 'sand'],
        paint: { 'fill-color': C.sand },
      },
      {
        id: 'aeroway-area', type: 'fill', source: 'omt', 'source-layer': 'aeroway', minzoom: 10,
        filter: ['all', ['==', ['geometry-type'], 'Polygon'], ['match', ['get', 'class'], ['aerodrome', 'apron', 'runway', 'taxiway', 'heliport'], true, false]],
        paint: { 'fill-color': ['match', ['get', 'class'], ['runway', 'taxiway'], C.road, C.urbanLight] },
      },

      // Shaded relief over the ground, under water and roads
      {
        id: 'hillshade', type: 'hillshade', source: 'terrain', maxzoom: 16,
        paint: {
          'hillshade-shadow-color': C.hillShadow,
          'hillshade-highlight-color': C.hillHighlight,
          'hillshade-accent-color': C.hillShadow,
          'hillshade-exaggeration': ramp(5, 0.7, 12, 0.45, 15, 0.25),
          'hillshade-illumination-direction': 315,
        },
      },

      // Water
      {
        id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water',
        filter: ['!=', ['get', 'brunnel'], 'tunnel'],
        paint: { 'fill-color': ['match', ['get', 'class'], 'ocean', C.ocean, C.lake] },
      },
      {
        id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway',
        filter: ['!=', ['get', 'brunnel'], 'tunnel'],
        paint: {
          'line-color': C.lake,
          'line-width': ramp(8, 0.5, 13, 1.5, 18, 8),
        },
      },

      // Buildings
      {
        id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 13,
        paint: { 'fill-color': C.building, 'fill-opacity': ramp(13, 0, 14.5, 1) },
      },

      // Roads (white, no colour per class: only width tells them apart)
      {
        id: 'aeroway-runway', type: 'line', source: 'omt', 'source-layer': 'aeroway', minzoom: 11,
        filter: ['all', ['==', ['geometry-type'], 'LineString'], ['match', ['get', 'class'], ['runway', 'taxiway'], true, false]],
        paint: {
          'line-color': C.road,
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 11, ['match', ['get', 'class'], 'runway', 3, 0.5], 17, ['match', ['get', 'class'], 'runway', 60, 15]],
        },
      },
      {
        id: 'road-tunnel', type: 'line', source: 'omt', 'source-layer': 'transportation',
        filter: ['all', ['==', ['get', 'brunnel'], 'tunnel'], ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'], true, false]],
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: { 'line-color': C.road, 'line-opacity': 0.45, 'line-width': roadWidth(), 'line-dasharray': [2, 1] },
      },
      {
        id: 'road-casing', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12,
        filter: ['all', ['!=', ['get', 'brunnel'], 'tunnel'], ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'], true, false]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': C.roadCasing, 'line-width': roadWidth(1.35) },
      },
      {
        id: 'road-minor', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12,
        filter: ['all', ['!=', ['get', 'brunnel'], 'tunnel'], ['match', ['get', 'class'], ['minor', 'service'], true, false]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': C.road, 'line-width': roadWidth(), 'line-opacity': ramp(12, 0.5, 14, 1) },
      },
      {
        id: 'road-path', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 15,
        filter: ['match', ['get', 'class'], ['path', 'track', 'pedestrian'], true, false],
        paint: { 'line-color': C.road, 'line-opacity': 0.7, 'line-width': ramp(15, 0.8, 18, 2.5), 'line-dasharray': [2, 2] },
      },
      {
        id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12,
        filter: ['all', ['==', ['get', 'class'], 'rail'], ['!=', ['get', 'brunnel'], 'tunnel']],
        paint: { 'line-color': C.urbanLight, 'line-width': ramp(12, 0.8, 18, 3), 'line-dasharray': [3, 3] },
      },
      {
        id: 'road-major', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 5,
        filter: ['all', ['!=', ['get', 'brunnel'], 'tunnel'], ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'], true, false]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': C.road, 'line-width': roadWidth() },
      },
      {
        id: 'boundary', type: 'line', source: 'omt', 'source-layer': 'boundary',
        filter: ['all', ['<=', ['get', 'admin_level'], 4], ['==', ['get', 'maritime'], 0]],
        paint: { 'line-color': C.road, 'line-opacity': 0.6, 'line-width': ramp(3, 0.6, 10, 1.5), 'line-dasharray': [3, 2] },
      },

      // Labels: uppercase, wide tracking, white with a dark outline
      {
        id: 'label-road', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 14,
        filter: ['!=', ['get', 'class'], 'ferry'],
        layout: {
          'symbol-placement': 'line',
          'text-field': NAME,
          'text-font': FONT_REGULAR,
          'text-size': ramp(14, 9, 18, 13),
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.1,
        },
        paint: { 'text-color': C.ink, 'text-halo-color': C.road, 'text-halo-width': 1.2 },
      },
      {
        id: 'label-water', type: 'symbol', source: 'omt', 'source-layer': 'water_name',
        layout: {
          'text-field': NAME,
          'text-font': FONT_ITALIC,
          'text-size': ramp(3, 10, 12, 14),
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.25,
          'text-max-width': 6,
        },
        paint: { ...labelPaint, 'text-halo-width': 1 },
      },
      {
        id: 'label-place-minor', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 12.5,
        filter: ['match', ['get', 'class'], ['suburb', 'neighbourhood', 'quarter', 'hamlet', 'village'], true, false],
        layout: {
          'text-field': NAME,
          'text-font': FONT_BOLD,
          'text-size': ramp(12.5, 10, 16, 13),
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.15,
          'text-max-width': 8,
        },
        paint: labelPaint,
      },
      {
        id: 'label-place-town', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 8,
        filter: ['==', ['get', 'class'], 'town'],
        layout: {
          'text-field': NAME,
          'text-font': FONT_BOLD,
          'text-size': ramp(8, 11, 14, 17),
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.12,
          'text-max-width': 8,
        },
        paint: labelPaint,
      },
      {
        id: 'label-place-city', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 4,
        filter: ['==', ['get', 'class'], 'city'],
        layout: {
          'text-field': NAME,
          'text-font': FONT_BOLD,
          'text-size': ramp(4, 11, 12, 22),
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.12,
          'text-max-width': 8,
        },
        paint: labelPaint,
      },
      {
        id: 'label-place-region', type: 'symbol', source: 'omt', 'source-layer': 'place', maxzoom: 9,
        filter: ['match', ['get', 'class'], ['state', 'province', 'country'], true, false],
        layout: {
          'text-field': NAME,
          'text-font': FONT_BOLD,
          'text-size': ramp(2, 11, 8, 18),
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.2,
          'text-max-width': 8,
        },
        paint: { ...labelPaint, 'text-opacity': 0.9 },
      },
    ],
  };
}
