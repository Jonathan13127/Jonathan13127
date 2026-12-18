/**
 * Day palette sampled pixel by pixel from a screenshot of the GTA VI map (day layer, GTABase render).
 * Only `waypoint` was chosen, not sampled: the user asked for a pink waypoint and route.
 */
export const PALETTE = {
  ocean: '#63a2bb',
  lake: '#78b7cb',
  sand: '#cbc3a0',
  land: '#80a392',
  hillShadow: '#71947d',
  hillHighlight: '#8eada0',
  vegetationLight: '#a7beb3',
  farmland: '#899e7d',
  urban: '#b0b6c1',
  urbanLight: '#cdcfd9',
  building: '#8897b0',
  road: '#ffffff',
  roadCasing: '#f2f1e8',
  ink: '#232830',
  waypoint: '#ec4899',
} as const;
