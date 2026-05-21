import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Fish, MapPin, Clock, Waves, CloudSun, Search, Star, Plus, CalendarDays, ThermometerSun, Wind, Droplets, Anchor, NotebookPen, SlidersHorizontal, Navigation, Crosshair, Radio, RefreshCw, AlertTriangle, Gauge, Database, ExternalLink } from 'lucide-react';
import './styles.css';

const WATER_TYPES = ['All', 'Pond', 'Lake', 'Reservoir', 'River', 'Water'];
const TARGETS = ['Any', 'Bass', 'Bluegill', 'Crappie', 'Catfish', 'Trout', 'Pickerel', 'Perch'];

const spotTypeStyles = {
  shoreline: 'spot-shoreline',
  structure: 'spot-structure',
  depth: 'spot-depth',
  current: 'spot-current',
  shade: 'spot-shade'
};

const fallbackWaters = [
  {
    id: 'fallback-1',
    name: 'Use My Location to Load Real Waters',
    type: 'Lake',
    distanceMiles: 0,
    lat: null,
    lon: null,
    species: ['Largemouth Bass', 'Bluegill', 'Pickerel', 'Sunfish'],
    structure: ['shoreline', 'shade', 'drop-offs'],
    lures: ['topwater', 'soft plastic worm', 'spinnerbait'],
    spots: [
      { name: 'Wind-blown shoreline', type: 'shoreline', x: 26, y: 30, best: 'Morning', score: 86, target: 'Bass / Bluegill', tactic: 'Tap Use My Location to replace this placeholder with actual nearby ponds, lakes, rivers, and reservoirs.' },
      { name: 'Shaded structure', type: 'structure', x: 66, y: 38, best: 'Late morning', score: 80, target: 'Bass / Panfish', tactic: 'Real spot pins are generated from each real water body type, then improved later with map/depth data.' }
    ]
  }
];

function baseScoreForWater(water, weather) {
  let score = 68;
  const current = weather?.current || {};
  const wind = current.windMph ?? 7;
  const temp = current.temperatureF ?? 68;
  const text = (current.text || '').toLowerCase();

  if (water.type === 'Pond' || water.type === 'Lake') score += 8;
  if (water.type === 'River') score += 5;
  if (water.distanceMiles <= 3) score += 2;
  if (wind >= 4 && wind <= 12) score += 7;
  if (wind > 18) score -= 12;
  if (temp >= 55 && temp <= 78) score += 6;
  if (text.includes('cloud') || text.includes('overcast')) score += 5;
  if (text.includes('rain')) score -= 2;
  if (text.includes('thunder') || text.includes('storm')) score -= 18;
  return Math.max(25, Math.min(96, Math.round(score)));
}

function scoreWithTarget(water, target, weather) {
  let score = baseScoreForWater(water, weather);
  if (target !== 'Any' && water.species?.some(s => s.toLowerCase().includes(target.toLowerCase()))) score += 7;
  if (target !== 'Any' && !water.species?.some(s => s.toLowerCase().includes(target.toLowerCase()))) score -= 10;
  return Math.max(18, Math.min(98, score));
}

function activityForHour(i, water, weather) {
  const hour = weather?.hourly?.[i];
  const date = hour ? new Date(hour.startTime) : new Date(Date.now() + i * 60 * 60 * 1000);
  const h = date.getHours();
  const lowLight = h <= 8 || h >= 18 ? 92 : h >= 11 && h <= 15 ? 42 : 68;
  const temp = hour?.temperature ?? weather?.current?.temperatureF ?? 68;
  const wind = parseInt(hour?.windSpeed || '', 10) || weather?.current?.windMph || 7;
  const forecast = (hour?.shortForecast || weather?.current?.text || '').toLowerCase();
  let weatherScore = 70;
  if (forecast.includes('cloud') || forecast.includes('overcast')) weatherScore += 10;
  if (forecast.includes('rain')) weatherScore -= 4;
  if (forecast.includes('thunder')) weatherScore -= 25;
  if (wind >= 4 && wind <= 12) weatherScore += 8;
  if (wind > 18) weatherScore -= 14;
  const tempScore = temp >= 55 && temp <= 78 ? 82 : temp > 84 || temp < 42 ? 45 : 64;
  const waterTypeBoost = water.type === 'River' ? 3 : water.type === 'Pond' ? 5 : 4;
  return Math.max(15, Math.min(98, Math.round(lowLight * 0.34 + weatherScore * 0.33 + tempScore * 0.25 + waterTypeBoost)));
}

function Badge({ children, kind = '' }) {
  return <span className={`badge ${kind}`}>{children}</span>;
}

function Metric({ icon: Icon, label, value }) {
  return <div className="metric"><span><Icon size={16}/>{label}</span><b>{value ?? '—'}</b></div>;
}

function ScoreRing({ score }) {
  return <div className="score-ring" style={{'--score': `${score}%`}}><div className="score-number">{score}</div><div className="score-sub">/100</div></div>;
}

function FishingSpotMap({ water, selectedSpot, setSelectedSpot }) {
  const activeSpot = water.spots?.[selectedSpot] || water.spots?.[0];
  const osmUrl = water.osmType && water.osmId ? `https://www.openstreetmap.org/${water.osmType}/${water.osmId}` : null;

  return (
    <div className="spot-map-wrap">
      <div className="section-title-row">
        <div>
          <h3>Where to fish on {water.name}</h3>
          <p>These are generated fishing zones based on real waterbody type. Add Mapbox/depth data later for exact contours.</p>
        </div>
        {osmUrl ? <a className="osm-link" href={osmUrl} target="_blank" rel="noreferrer"><ExternalLink size={14}/> OSM</a> : <Badge kind="dark">Spot map</Badge>}
      </div>
      <div className={`spot-map ${water.type?.toLowerCase()}`}>
        <div className="shore shore-left"></div>
        <div className="shore shore-right"></div>
        <div className="underwater-hump"></div>
        {water.type === 'River' && <div className="river-current"></div>}
        {water.spots?.map((spot, index) => (
          <button
            key={spot.name}
            className={`map-pin ${spotTypeStyles[spot.type] || ''} ${selectedSpot === index ? 'active' : ''}`}
            style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
            onClick={() => setSelectedSpot(index)}
            aria-label={spot.name}
          />
        ))}
      </div>
      {activeSpot && (
        <div className="spot-detail">
          <div>
            <h4>{activeSpot.name}</h4>
            <p>Best time: {activeSpot.best} • Target: {activeSpot.target}</p>
          </div>
          <Badge kind="dark">{activeSpot.score}/100</Badge>
          <p className="tactic">{activeSpot.tactic}</p>
        </div>
      )}
      <div className="legend">
        {Object.entries(spotTypeStyles).map(([label, cls]) => <span key={label}><i className={cls}></i>{label}</span>)}
      </div>
    </div>
  );
}

function LivePanel({ coords, weather, watersMeta, loading, error, onLocate, onRefresh, radiusMiles, setRadiusMiles }) {
  return (
    <div className="card live-panel">
      <div className="live-head">
        <h3><Radio size={18}/> Live location + feeds</h3>
        <button onClick={onRefresh} disabled={loading}><RefreshCw size={16}/> Refresh</button>
      </div>
      {error && <div className="warn"><AlertTriangle size={16}/>{error}</div>}
      <div className="live-actions">
        <button className="primary" onClick={onLocate}><Crosshair size={16}/> Use my location</button>
        <label>Search radius
          <select value={radiusMiles} onChange={(e) => setRadiusMiles(Number(e.target.value))}>
            <option value={5}>5 mi</option>
            <option value={10}>10 mi</option>
            <option value={15}>15 mi</option>
            <option value={25}>25 mi</option>
            <option value={40}>40 mi</option>
          </select>
        </label>
      </div>
      <div className="condition-grid">
        <Metric icon={ThermometerSun} label="Air temp" value={weather?.current?.temperatureF ? `${weather.current.temperatureF}°F` : '—'} />
        <Metric icon={Wind} label="Wind" value={weather?.current?.windMph != null ? `${weather.current.windMph} mph` : '—'} />
        <Metric icon={Droplets} label="Humidity" value={weather?.current?.humidity != null ? `${weather.current.humidity}%` : '—'} />
        <Metric icon={Database} label="Real waters" value={watersMeta?.count != null ? watersMeta.count : '—'} />
      </div>
      <p className="live-summary">
        {coords ? `GPS: ${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}` : 'Tap Use my location to search actual nearby lakes, ponds, rivers, and reservoirs.'}
        {weather?.location?.city ? ` • Weather: ${weather.location.city}, ${weather.location.state}` : ''}
      </p>
      <p className="source-line">Waterbody source: OpenStreetMap/Overpass. Weather source: National Weather Service.</p>
    </div>
  );
}

function App() {
  const [selectedType, setSelectedType] = useState('All');
  const [target, setTarget] = useState('Any');
  const [query, setQuery] = useState('');
  const [radiusMiles, setRadiusMiles] = useState(15);
  const [coords, setCoords] = useState(null);
  const [weather, setWeather] = useState(null);
  const [watersMeta, setWatersMeta] = useState(null);
  const [waters, setWaters] = useState(fallbackWaters);
  const [selectedId, setSelectedId] = useState(fallbackWaters[0].id);
  const [selectedSpot, setSelectedSpot] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [catchLog, setCatchLog] = useState(() => {
    try { return JSON.parse(localStorage.getItem('fishwindow-real-catches')) || []; } catch { return []; }
  });
  const [newCatch, setNewCatch] = useState('');

  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/service-worker.js').catch(() => {});
  }, []);

  useEffect(() => {
    localStorage.setItem('fishwindow-real-catches', JSON.stringify(catchLog));
  }, [catchLog]);

  async function fetchJson(url) {
    const resp = await fetch(url);
    if (!resp.ok) {
      let msg = `Request failed: ${resp.status}`;
      try { msg = (await resp.json()).error || msg; } catch {}
      throw new Error(msg);
    }
    return resp.json();
  }

  async function loadForCoords(nextCoords = coords) {
    if (!nextCoords) return;
    setLoading(true);
    setError('');
    try {
      const [weatherData, waterData] = await Promise.all([
        fetchJson(`/api/weather?lat=${nextCoords.lat}&lon=${nextCoords.lon}`),
        fetchJson(`/api/nearby-waters?lat=${nextCoords.lat}&lon=${nextCoords.lon}&radiusMiles=${radiusMiles}`)
      ]);
      setWeather(weatherData);
      setWatersMeta(waterData);
      const realWaters = waterData.waters?.length ? waterData.waters : fallbackWaters;
      setWaters(realWaters);
      setSelectedId(realWaters[0].id);
      setSelectedSpot(0);
    } catch (err) {
      setError(err.message || 'Live lookup failed');
    } finally {
      setLoading(false);
    }
  }

  function locate() {
    if (!navigator.geolocation) {
      setError('This browser does not support geolocation.');
      return;
    }
    setLoading(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setCoords(next);
        loadForCoords(next);
      },
      (err) => {
        setLoading(false);
        setError(err.message || 'Location permission denied.');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  }

  useEffect(() => {
    if (coords) loadForCoords(coords);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [radiusMiles]);

  const ranked = useMemo(() => waters
    .filter(w => selectedType === 'All' || w.type === selectedType)
    .filter(w => `${w.name} ${w.type} ${(w.species || []).join(' ')}`.toLowerCase().includes(query.toLowerCase()))
    .map(w => ({ ...w, score: scoreWithTarget(w, target, weather) }))
    .sort((a,b) => b.score - a.score || a.distanceMiles - b.distanceMiles), [waters, selectedType, query, target, weather]);

  const selected = ranked.find(w => w.id === selectedId) || ranked[0] || waters[0];
  const selectedScore = scoreWithTarget(selected, target, weather);
  const bestNow = ranked[0] || selected;
  const activeSpot = selected.spots?.[selectedSpot] || selected.spots?.[0];

  const hourly = Array.from({ length: 10 }, (_, i) => {
    const hour = weather?.hourly?.[i];
    const label = hour ? new Date(hour.startTime).toLocaleTimeString([], { hour: 'numeric' }) : `${i + 1}h`;
    return { time: label, score: activityForHour(i, selected, weather), forecast: hour?.shortForecast || '' };
  });
  const bestHour = [...hourly].sort((a,b) => b.score - a.score)[0];

  function addCatch() {
    if (!newCatch.trim()) return;
    setCatchLog([{ species: newCatch.trim(), place: selected.name, time: 'Just now', length: '—' }, ...catchLog]);
    setNewCatch('');
  }

  return (
    <main className="app">
      <header className="hero">
        <div className="brand"><div className="logo"><Fish size={28}/></div><div><h1>FishWindow Real Nearby</h1><p>Real nearby waters from your GPS + live weather scoring.</p></div></div>
        <button className="location-btn" onClick={locate} disabled={loading}><Crosshair size={16}/>{loading ? 'Loading...' : 'Use my location'}</button>
      </header>

      <section className="grid top-grid">
        <div className="card hero-card">
          <div>
            <p className="eyebrow">Best real nearby water right now</p>
            <h2>{bestNow.name}</h2>
            <div className="badges">
              <Badge kind="peak">{bestNow.score >= 88 ? 'Peak' : bestNow.score >= 75 ? 'Great' : 'Good'} bite</Badge>
              <Badge><MapPin size={13}/>{bestNow.distanceMiles ?? 0} mi</Badge>
              <Badge><Waves size={13}/>{bestNow.type}</Badge>
              <Badge kind="live"><Radio size={13}/>Live weather</Badge>
            </div>
            <p className="summary">Start at <b>{bestNow.spots?.[0]?.name || 'the most fishable shoreline'}</b>. Likely catches: {(bestNow.species || []).slice(0, 4).join(', ')}.</p>
          </div>
          <ScoreRing score={bestNow.score}/>
        </div>

        <LivePanel coords={coords} weather={weather} watersMeta={watersMeta} loading={loading} error={error} onLocate={locate} onRefresh={() => loadForCoords(coords)} radiusMiles={radiusMiles} setRadiusMiles={setRadiusMiles}/>
      </section>

      <section className="grid main-grid">
        <aside className="card finder">
          <h3><SlidersHorizontal size={18}/> Real waters near me</h3>
          <label className="search"><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search water or species..." /></label>
          <div className="chips">{WATER_TYPES.map(t => <button key={t} className={selectedType === t ? 'active' : ''} onClick={() => setSelectedType(t)}>{t}</button>)}</div>
          <label className="select-label">Target species<select value={target} onChange={(e) => setTarget(e.target.value)}>{TARGETS.map(t => <option key={t}>{t}</option>)}</select></label>
          <div className="water-list">
            {ranked.map(w => (
              <button key={w.id} className={`water-row ${selected.id === w.id ? 'selected' : ''}`} onClick={() => { setSelectedId(w.id); setSelectedSpot(0); }}>
                <span><b>{w.name}</b><small>{w.type} • {w.distanceMiles ?? 0} mi away</small></span>
                <Badge kind={w.score >= 88 ? 'peak' : w.score >= 75 ? 'great' : ''}>{w.score}</Badge>
                <em>{(w.species || []).slice(0, 3).join(', ')}</em>
                {w.osmId && <em className="live-tag">Real OpenStreetMap waterbody</em>}
              </button>
            ))}
          </div>
        </aside>

        <section className="card detail">
          <div className="detail-head">
            <div><p className="eyebrow">Selected real water</p><h2>{selected.name}</h2><p>{selected.type} • {selected.distanceMiles ?? 0} miles away • source: {selected.osmId ? 'OpenStreetMap' : 'placeholder'}</p></div>
            <ScoreRing score={selectedScore}/>
          </div>

          <div className="metric-grid">
            <Metric icon={Waves} label="Water" value={selected.type}/>
            <Metric icon={Navigation} label="Best spot" value={activeSpot?.name}/>
            <Metric icon={Anchor} label="Distance" value={`${selected.distanceMiles ?? 0} mi`}/>
            <Metric icon={Clock} label="Peak hour" value={bestHour.time}/>
          </div>

          <FishingSpotMap water={selected} selectedSpot={selectedSpot} setSelectedSpot={setSelectedSpot}/>

          <div className="hourly">
            <h3>Hourly fish activity for {activeSpot?.name || selected.name}</h3>
            {hourly.map(h => <div className="bar-row" key={h.time} title={h.forecast}><span>{h.time}</span><div><i style={{width: `${h.score}%`}}></i></div><b>{h.score}</b></div>)}
          </div>

          <div className="info-grid">
            <div><h4>Likely catches</h4>{(selected.species || []).map(s => <Badge key={s} kind="fish">{s}</Badge>)}</div>
            <div><h4>Likely structure</h4>{(selected.structure || []).map(s => <Badge key={s}>{s}</Badge>)}</div>
            <div><h4>Recommended bait</h4>{(selected.lures || []).map(s => <Badge key={s} kind="bait">{s}</Badge>)}</div>
          </div>
        </section>
      </section>

      <section className="grid bottom-grid">
        <div className="card trip">
          <h3><CalendarDays size={18}/> Trip planner</h3>
          <div className="trip-box">
            <p>Recommended trip</p>
            <h2>Go to {selected.name} around {bestHour.time}</h2>
            <p>Start at <b>{activeSpot?.name}</b>. Target <b>{activeSpot?.target}</b>. {activeSpot?.tactic}</p>
            <p className="muted">This version finds real nearby waters, but the within-water spot pins are generated heuristics until you add real contour, access, and structure data.</p>
          </div>
        </div>

        <div className="card log">
          <h3><NotebookPen size={18}/> Catch log</h3>
          <div className="add-row"><input value={newCatch} onChange={(e) => setNewCatch(e.target.value)} placeholder="Log species..." /><button onClick={addCatch}><Plus size={18}/></button></div>
          {(catchLog.length ? catchLog : [{species:'Try logging your first catch', place:selected.name, time:'', length:''}]).map((c, i) => <div key={i} className="catch"><b>{c.species}</b><span>{c.place} {c.time ? `• ${c.time}` : ''}</span>{c.length && <small>Length: {c.length}</small>}</div>)}
        </div>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
