import type { CreaFoodItem } from '../types/nutrition';

/**
 * Compact tuple representation for curated CREA / BDA-IEO / USDA FoodData Central CC0
 * Italian everyday foods, expanding cleanly to full CreaFoodItem records at module load.
 *
 * Fields:
 * [0] id, [1] name, [2] category, [3] portionG, [4] portionLabel,
 * [5] carbs, [6] sugars, [7] fiber, [8] protein, [9] fat,
 * [10] gi, [11] nova, [12] allergens, [13] frequency, [14] tip, [15] aliases?, [16] salt?
 */
export type CompactFoodTuple = [
  id: string,
  name: string,
  category: CreaFoodItem['category'],
  portionG: number,
  portionLabel: string,
  carbs: number,
  sugars: number,
  fiber: number,
  protein: number,
  fat: number,
  gi: number,
  nova: 1 | 2 | 3 | 4,
  allergens: string[],
  frequency: string,
  tip: string,
  aliases?: string[],
  salt?: number,
];

export function expandCompactFoods(rows: CompactFoodTuple[]): CreaFoodItem[] {
  return rows.map(
    ([
      id,
      name,
      category,
      creaPortionGrams,
      creaPortionLabel,
      carbsPer100g,
      sugarsPer100g,
      fiberPer100g,
      proteinPer100g,
      fatPer100g,
      glycemicIndex,
      novaGroup,
      allergens,
      frequencyCrea,
      mindfulTip,
      aliases,
      saltPer100g,
    ]) => ({
      id,
      name,
      category,
      creaPortionGrams,
      creaPortionLabel,
      carbsPer100g,
      sugarsPer100g,
      fiberPer100g,
      proteinPer100g,
      fatPer100g,
      glycemicIndex,
      novaGroup,
      allergens,
      frequencyCrea,
      mindfulTip,
      ...(aliases && aliases.length > 0 ? { aliases } : {}),
      ...(typeof saltPer100g === 'number' ? { saltPer100g } : {}),
    }),
  );
}
