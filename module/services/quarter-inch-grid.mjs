// SPDX-License-Identifier: GPL-3.0-only
// 1" major / 1/4" minor tactical square grid style for Foundry VTT v14 (#983).
// Renders crisp 1" borders plus subtle 1/4" subdivisions with zoom-out anti-moiré fading.

export const QUARTER_INCH_GRID_STYLE = "quarterInch";

export const DEFAULT_SCENE_GRID_APPEARANCE = Object.freeze({
  style: QUARTER_INCH_GRID_STYLE,
  color: "#dbe6f2",
  alpha: 0.32,
  thickness: 2
});

export const QUARTER_INCH_FRAGMENT_SHADER = `
  uniform lowp int style;

  vec4 _main() {
    float majorDist = edgeDistance(vGridCoord);
    float major = lineCoverage(majorDist, thickness);
    if ( !TYPE_IS_SQUARE ) {
      return color * major;
    }
    float minorDist = edgeDistance(vGridCoord * 4.0) * 0.25;
    float minorThickness = max(thickness * 0.55, 1.0 / max(resolution, 1.0));
    float minorFade = clamp((resolution - 12.0) / 20.0, 0.0, 1.0);
    float minor = lineCoverage(minorDist, minorThickness) * 0.38 * minorFade;
    return color * max(major, minor);
  }
`;

/**
 * Register the 1" / 1/4" minor-line grid style on Foundry v14's CONFIG.Canvas.gridStyles.
 * Safe no-op when called outside a Foundry canvas environment.
 */
export function registerQuarterInchGridStyle({
  BaseGridShader = globalThis.foundry?.canvas?.rendering?.shaders?.GridShader,
  gridStyles = globalThis.CONFIG?.Canvas?.gridStyles
} = {}) {
  if (typeof BaseGridShader !== "function" || !gridStyles || typeof gridStyles !== "object") {
    return null;
  }
  class QuarterInchGridShader extends BaseGridShader {
    static _fragmentShader = QUARTER_INCH_FRAGMENT_SHADER;
  }
  gridStyles[QUARTER_INCH_GRID_STYLE] = {
    label: "BA.GridStyle.QuarterInch",
    shaderClass: QuarterInchGridShader,
    shaderOptions: {style: 0}
  };
  return QuarterInchGridShader;
}

/**
 * Apply Car Wars tactical grid defaults to newly created square Scenes without
 * overwriting any grid properties the caller or GM explicitly provided.
 */
export function applyDefaultSceneGrid(scene, data = {}) {
  if (typeof scene?.updateSource !== "function") return null;
  const provided = data?.grid && typeof data.grid === "object" ? data.grid : {};
  const squareType = globalThis.CONST?.GRID_TYPES?.SQUARE ?? 1;
  const effectiveType = provided.type ?? scene.grid?.type ?? squareType;
  if (Number(effectiveType) !== squareType) return null;

  const patch = {};
  for (const [key, value] of Object.entries(DEFAULT_SCENE_GRID_APPEARANCE)) {
    if (!Object.hasOwn(provided, key) || provided[key] === undefined || provided[key] === null || provided[key] === "") {
      patch[key] = value;
    }
  }
  if (!Object.keys(patch).length) return null;
  scene.updateSource({grid: patch});
  return patch;
}
