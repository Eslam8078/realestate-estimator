// Synthetic demo listings (random, generated). NOT real market data.
// Demo companies are deliberately obviously-fake names and are flagged
// company_is_demo: true so every screen can mark them as demo data.
// Real companies and listings arrive later through the admin data ingest.
const CITIES = { Cairo: ['Nasr City', 'Maadi', 'Heliopolis', 'Zamalek'], Giza: ['Dokki', '6th of October', 'Sheikh Zayed'], Alexandria: ['Smouha', 'San Stefano', 'Miami'], 'New Cairo': ['Fifth Settlement', 'Rehab', 'Madinaty'] };
const BASE = { Cairo: 30000, Giza: 24000, Alexandria: 20000, 'New Cairo': 38000 };
const TYPES = ['apartment', 'apartment', 'apartment', 'studio', 'duplex', 'townhouse', 'villa'];
export const DEMO_COMPANIES = ['Demo Developments', 'Sample Properties', 'Example Estates', 'Placeholder Homes', 'Test Realty Group', 'Mock Towers'];

function rng(seed) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296); }

export function demoListings(n = 60) {
  const r = rng(42), out = [];
  for (let i = 0; i < n; i++) {
    const city = Object.keys(CITIES)[Math.floor(r() * 4)];
    const district = CITIES[city][Math.floor(r() * CITIES[city].length)];
    const type = TYPES[Math.floor(r() * TYPES.length)];
    const area = Math.round((type === 'studio' ? 40 : type === 'villa' ? 300 : 90) * (0.7 + r() * 0.9));
    const price = Math.round((BASE[city] * area * (0.8 + r() * 0.5) * 1) / 5000) * 5000;
    const monthsAgo = Math.floor(r() * 12);
    const d = new Date(Date.UTC(2026, 10, 15 - 0)); d.setUTCMonth(d.getUTCMonth() - monthsAgo);
    const trendFactor = 1 - monthsAgo * 0.008; // synthetic gentle upward trend
    const withCompany = r() > 0.15; // a few listings have no company (direct owner)
    out.push({ listed_on: d.toISOString().slice(0, 10), title: `${type[0].toUpperCase() + type.slice(1)} in ${district}`, description: 'Demo listing (synthetic data).', city, district, property_type: type, area_sqm: area, bedrooms: type === 'studio' ? 0 : 1 + Math.floor(r() * 4), bathrooms: 1 + Math.floor(r() * 3), floor: Math.floor(r() * 10), year_built: 1995 + Math.floor(r() * 30), has_parking: r() > 0.5, has_elevator: r() > 0.4, has_garden: r() > 0.8, has_pool: r() > 0.9, asking_price: Math.round((price * trendFactor) / 5000) * 5000, source: 'demo', ...(withCompany ? { company: DEMO_COMPANIES[Math.floor(r() * DEMO_COMPANIES.length)], company_is_demo: true } : {}) });
  }
  return out;
}
