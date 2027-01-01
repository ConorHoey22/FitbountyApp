// Body weights are saved in kg. These turn them into pounds and stone, and back.

const LBS_PER_KG = 2.20462;

export const lbsToKg = (lbs) => lbs / LBS_PER_KG;
export const stToKg = (st, lbs = 0) => lbsToKg(st * 14 + lbs);
export const kgToLbs = (kg) => kg * LBS_PER_KG;

const toTenths = (lbs) => Math.round(lbs * 10);

// To one decimal place, e.g. 76 kg → 167.6
export const kgToExactLbs = (kg) => toTenths(kgToLbs(kg)) / 10;

// Pounds as [stones, pounds]. Rounded once, then split in whole tenths (140 in a stone),
// so never "11st 14lbs" or "9st 6.699999lbs"
const splitStone = (lbs) => {
  const total = toTenths(lbs);
  return [Math.floor(total / 140), (total % 140) / 10];
};

// 76 kg → "11st 13.6lbs"
export const kgToStone = (kg) => {
  const [st, lbs] = splitStone(kgToLbs(kg));
  return `${st}st ${lbs}lbs`;
};

// Short label for the graph: 161 lbs → "11st 7"
export const lbsToStoneLabel = (pounds) => {
  const [st, lbs] = splitStone(pounds);
  return `${st}st ${lbs}`;
};

// The unit chosen in setup (profile.unitMeasurement) → 'kg', 'st' or 'lbs'. Not chosen → null.
// 'Lb' was used by an early version of setup.
const UNITS = { kg: 'kg', stone: 'st', st: 'st', pounds: 'lbs', lbs: 'lbs', lb: 'lbs' };
export const toWeightUnit = (saved) => UNITS[String(saved ?? '').trim().toLowerCase()] ?? null;
