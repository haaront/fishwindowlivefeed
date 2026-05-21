function haversineMiles(aLat, aLon, bLat, bLon) {
  const R = 3958.8;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);
  const x = Math.sin(dLat/2)**2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon/2)**2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

function typeFromTags(tags = {}) {
  const water = (tags.water || tags.waterway || tags.natural || tags.landuse || '').toLowerCase();
  const name = (tags.name || '').toLowerCase();
  if (tags.waterway === 'river' || tags.waterway === 'stream' || name.includes('river') || name.includes('brook') || name.includes('creek')) return 'River';
  if (water.includes('pond') || name.includes('pond')) return 'Pond';
  if (water.includes('reservoir') || name.includes('reservoir')) return 'Reservoir';
  if (water.includes('lake') || name.includes('lake')) return 'Lake';
  if (water.includes('basin')) return 'Pond';
  return 'Water';
}

function likelySpecies(type, lat) {
  if (type === 'River') return ['Smallmouth Bass', 'Trout', 'Catfish', 'Fallfish'];
  if (type === 'Pond') return ['Largemouth Bass', 'Bluegill', 'Chain Pickerel', 'Sunfish'];
  if (type === 'Reservoir') return ['Largemouth Bass', 'Smallmouth Bass', 'Walleye', 'Yellow Perch'];
  return ['Largemouth Bass', 'Bluegill', 'Crappie', 'Yellow Perch'];
}

function generatedSpots(type) {
  if (type === 'River') return [
    { name: 'Current seam', type: 'current', x: 31, y: 28, best: 'Morning/evening', score: 84, target: 'Smallmouth / Trout', tactic: 'Cast upstream and let bait drift along the slower edge of current.' },
    { name: 'Bridge/wood eddy', type: 'structure', x: 63, y: 45, best: 'Late morning', score: 78, target: 'Bass / Trout', tactic: 'Fish behind obstructions where current softens.' },
    { name: 'Outside bend', type: 'depth', x: 73, y: 68, best: 'Evening', score: 75, target: 'Catfish / Bass', tactic: 'Work deeper cut-bank water slowly near bottom.' }
  ];
  return [
    { name: 'Wind-blown shoreline', type: 'shoreline', x: 26, y: 30, best: 'Morning', score: 86, target: 'Bass / Bluegill', tactic: 'Start on the bank receiving light wind because bait often stacks there.' },
    { name: 'Shaded structure', type: 'structure', x: 66, y: 38, best: 'Late morning', score: 80, target: 'Bass / Panfish', tactic: 'Cast around docks, wood, rocks, or overhanging trees.' },
    { name: 'Deeper middle edge', type: 'depth', x: 55, y: 62, best: 'Midday', score: 67, target: 'Bass / Pickerel', tactic: 'Slow down and fish deeper edges when the sun gets high.' },
    { name: 'Evening shallows', type: 'shade', x: 39, y: 78, best: 'Sunset', score: 88, target: 'Bass / Bluegill', tactic: 'Use topwater or small moving baits as fish push shallow again.' }
  ];
}

export default async function handler(req, res) {
  try {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const radiusMiles = Math.min(Math.max(Number(req.query.radiusMiles || 15), 2), 40);
    const radiusMeters = Math.round(radiusMiles * 1609.34);

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return res.status(400).json({ error: 'lat and lon are required numbers' });
    }

    const query = `
[out:json][timeout:25];
(
  way(around:${radiusMeters},${lat},${lon})["natural"="water"]["name"];
  relation(around:${radiusMeters},${lat},${lon})["natural"="water"]["name"];
  way(around:${radiusMeters},${lat},${lon})["water"]["name"];
  relation(around:${radiusMeters},${lat},${lon})["water"]["name"];
  way(around:${radiusMeters},${lat},${lon})["landuse"="reservoir"]["name"];
  relation(around:${radiusMeters},${lat},${lon})["landuse"="reservoir"]["name"];
  way(around:${radiusMeters},${lat},${lon})["waterway"~"river|stream"]["name"];
  relation(around:${radiusMeters},${lat},${lon})["waterway"~"river|stream"]["name"];
);
out center tags 80;`;

    const resp = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'User-Agent': 'FishWindow private prototype' },
      body: new URLSearchParams({ data: query })
    });

    if (!resp.ok) throw new Error(`Overpass failed: ${resp.status}`);
    const data = await resp.json();

    const byName = new Map();
    for (const el of data.elements || []) {
      const tags = el.tags || {};
      const name = tags.name;
      const centerLat = el.center?.lat || el.lat;
      const centerLon = el.center?.lon || el.lon;
      if (!name || !Number.isFinite(centerLat) || !Number.isFinite(centerLon)) continue;
      if (/wastewater|sewage|treatment|settling|lagoon|pool|fountain|stormwater/i.test(name)) continue;

      const type = typeFromTags(tags);
      const key = `${name.toLowerCase()}-${type}`;
      const distance = haversineMiles(lat, lon, centerLat, centerLon);
      const existing = byName.get(key);
      if (!existing || distance < existing.distanceMiles) {
        byName.set(key, {
          id: `${el.type}-${el.id}`,
          osmType: el.type,
          osmId: el.id,
          name,
          type,
          lat: centerLat,
          lon: centerLon,
          distanceMiles: Number(distance.toFixed(1)),
          tags,
          species: likelySpecies(type, lat),
          structure: type === 'River' ? ['current seams', 'eddies', 'outside bends', 'bridge pilings'] : ['shoreline', 'shade', 'weed beds', 'drop-offs'],
          lures: type === 'River' ? ['inline spinner', 'tube jig', 'drifted worm'] : ['topwater', 'soft plastic worm', 'spinnerbait', 'small jig'],
          spots: generatedSpots(type)
        });
      }
    }

    const waters = [...byName.values()]
      .sort((a,b) => a.distanceMiles - b.distanceMiles)
      .slice(0, 30);

    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=7200');
    return res.status(200).json({
      source: 'OpenStreetMap Overpass API',
      updated: new Date().toISOString(),
      origin: { lat, lon },
      radiusMiles,
      count: waters.length,
      waters
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Nearby water lookup failed' });
  }
}
