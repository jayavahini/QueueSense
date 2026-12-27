import { useState } from 'react';
const json = url => fetch(url).then(r => { if (!r.ok) throw new Error('The map service is busy. Try again in a minute.'); return r.json(); });

// Real hospitals and offices from OpenStreetMap. These have no live queue.
export default function NearbyPublic() {
  const [text, setText] = useState(''), [list, setList] = useState([]), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  const find = async point => {
    setBusy(true); setNote('Searching…'); setList([]);
    try {
      let at = point;
      if (at) {
        const check = await json(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${at[0]}&lon=${at[1]}`);
        if (check.address?.country_code?.toLowerCase() !== 'in') { setNote('Nearby service discovery is limited to locations within India.'); return; }
      }
      if (!at) {
        const [hit] = await json(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(text)}`);
        if (!hit) return setNote('Location not found. Try a town or area name.');
        at = [hit.lat, hit.lon];
      }
      const near = `(around:7000,${at[0]},${at[1]})`;
      const q = `[out:json][timeout:25];(nwr["amenity"~"^(hospital|clinic|doctors|health_centre|townhall|post_office|community_centre)$"]${near};nwr["healthcare"~"^(hospital|clinic|doctor|centre)$"]${near};nwr["office"="government"]${near};);out center 60;`;
      const { elements } = await json(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(q)}`);
      const found = elements.filter(e => e.tags?.name);
      setList(found);
      setNote(found.length ? `${found.length} places within 7 km` : 'No named places found within 7 km.');
    } catch (e) { setNote(e.message); } finally { setBusy(false); }
  };
  const locate = () => navigator.geolocation.getCurrentPosition(p => find([p.coords.latitude, p.coords.longitude]), () => setNote('Location is off. Type a town or area instead.'));
  return <section id="nearby-all" style={{ marginTop: 32 }}>
    <h2>Explore nearby services across India</h2>
    <p>Search by a hospital, clinic, government office, town or area. Results come from OpenStreetMap; live queue estimates are available only for places registered on QueueSense.</p>
    <form onSubmit={e => { e.preventDefault(); if (text.trim()) find(); }} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <input value={text} onChange={e => setText(e.target.value)} placeholder="Place name, town or area, e.g. Apollo Hospital, Tenali" style={{ flex: '1 1 220px', padding: 12 }} />
      <button className="btn" disabled={busy}>Search</button>
      <button type="button" className="btn" disabled={busy} onClick={locate}>Use my location</button>
    </form>
    <p role="status">{note}</p>
    <ul>{list.map(e => <li key={`${e.type}${e.id}`}>{e.tags.name} ({(e.tags.amenity || e.tags.healthcare || e.tags.office || 'public service').replaceAll('_', ' ')}) <a target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${e.lat ?? e.center.lat},${e.lon ?? e.center.lon}`}>Open map</a></li>)}</ul>
  </section>;
}
