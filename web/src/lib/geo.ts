/** Approximate district centres (lat, lon), enough to place bubbles on a schematic map. Not survey-grade. */
export const COORDS: Record<string, [number, number]> = {
  'cairo|nasr city': [30.0626, 31.33], 'cairo|maadi': [29.9602, 31.2569], 'cairo|heliopolis': [30.0911, 31.3225], 'cairo|zamalek': [30.0609, 31.2193],
  'giza|dokki': [30.0384, 31.2118], 'giza|6th of october': [29.9285, 30.9188], 'giza|sheikh zayed': [30.0131, 30.9814],
  'new cairo|fifth settlement': [30.0075, 31.4913], 'new cairo|rehab': [30.06, 31.49], 'new cairo|madinaty': [30.097, 31.643],
  'alexandria|smouha': [31.2156, 29.9425], 'alexandria|san stefano': [31.2455, 29.9667], 'alexandria|miami': [31.2693, 29.9979],
};
export interface Region { id: string; label: string; lat: [number, number]; lon: [number, number] }
export const REGIONS: Region[] = [
  { id: 'cairo', label: 'Greater Cairo', lat: [29.88, 30.14], lon: [30.86, 31.7] },
  { id: 'alex', label: 'Alexandria', lat: [31.19, 31.3], lon: [29.9, 30.05] },
];
export const coordOf = (city: string, district: string) => COORDS[`${city.toLowerCase()}|${district.toLowerCase()}`];

/** Equirectangular projection into a w x h box (north up). Returns null when outside the region. */
export function project(lat: number, lon: number, r: Region, w: number, h: number, pad = 28): { x: number; y: number } | null {
  if (lat < r.lat[0] || lat > r.lat[1] || lon < r.lon[0] || lon > r.lon[1]) return null;
  const x = pad + ((lon - r.lon[0]) / (r.lon[1] - r.lon[0])) * (w - 2 * pad);
  const y = pad + (1 - (lat - r.lat[0]) / (r.lat[1] - r.lat[0])) * (h - 2 * pad);
  return { x, y };
}
