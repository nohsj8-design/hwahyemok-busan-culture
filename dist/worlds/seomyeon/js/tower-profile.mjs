// Photograph-informed dimensions for this interpretation, not surveyed drawings.
// Sources and uncertainty: docs/busan-tower-shape-review.md (repository only).
export const TOWER_H = 23;
// The broad face points toward the game's subway spawn. This is a game layout,
// not a claim about the historical monument's compass orientation.
export const TOWER_FRONT_YAW = Math.PI / 2 - 137.5 * Math.PI / 180;
export const TOWER_PROFILE = Object.freeze({
  base: 0.65,
  finRoot: 7.35,
  topHalfWidth: 2.70,
  panelDepth: 0.95,
  crownY: 20.05,
  statueHeight: 4.2,
  arches: [
    { angle: 0, radius: 5.55, height: 11.25, band: 0.68, depth: 1.05 },
    { angle: Math.PI / 3, radius: 5.55, height: 7.15, band: 0.62, depth: 1.0 },
    { angle: 2 * Math.PI / 3, radius: 5.55, height: 7.15, band: 0.62, depth: 1.0 },
  ],
});
