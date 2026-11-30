// Synthetic demo listings (random, generated). NOT real market data.
const CITIES = { Cairo: ['Nasr City', 'Maadi', 'Heliopolis', 'Zamalek'], Giza: ['Dokki', '6th of October', 'Sheikh Zayed'], Alexandria: ['Smouha', 'San Stefano', 'Miami'], 'New Cairo': ['Fifth Settlement', 'Rehab', 'Madinaty'] };
const BASE = { Cairo: 30000, Giza: 24000, Alexandria: 20000, 'New Cairo': 38000 };
const TYPES = ['apartment', 'apartment', 'apartment', 'studio', 'duplex', 'townhouse', 'villa'];

function rng(seed) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296); }

export function demoListings(n = 40) {
  const r = rng(42), out = [];
  for (let i = 0; i < n; i++) {
    const city = Object.keys(CITIES)[Math.floor(r() * 4)];
    const district = CITIES[city][Math.floor(r() * CITIES[city].length)];
    const type = TYPES[Math.floor(r() * TYPES.length)];
    const area = Math.round((type === 'studio' ? 40 : type === 'villa' ? 300 : 90) * (0.7 + r() * 0.9));
    const price = Math.round((BASE[city] * area * (0.8 + r() * 0.5)) / 5000) * 5000;
    out.push({ title: `${type[0].toUpperCase() + type.slice(1)} in ${district}`, description: 'Demo listing (synthetic data).', city, district, property_type: type, area_sqm: area, bedrooms: type === 'studio' ? 0 : 1 + Math.floor(r() * 4), bathrooms: 1 + Math.floor(r() * 3), floor: Math.floor(r() * 10), year_built: 1995 + Math.floor(r() * 30), has_parking: r() > 0.5, has_elevator: r() > 0.4, has_garden: r() > 0.8, has_pool: r() > 0.9, asking_price: price, source: 'demo' });
  }
  return out;
}
