import { useState } from 'react';

export const emptyPlace = { name: '', type: 'Hospital', area: '', city: '', state: '', lat: '', lng: '', minutes: '5' };
export const placeOk = p =>
  ['name', 'area', 'city', 'state'].every(k => String(p[k] ?? '').trim()) &&
  Number.isFinite(Number(p.lat)) && String(p.lat).trim() !== '' &&
  Number.isFinite(Number(p.lng)) && String(p.lng).trim() !== '' &&
  Math.abs(Number(p.lat)) <= 90 && Math.abs(Number(p.lng)) <= 180 &&
  Number.isFinite(Number(p.minutes)) && Number(p.minutes) > 0;

const labels = { name: 'Place name', area: 'Area / full address', city: 'City', state: 'State', lat: 'Latitude', lng: 'Longitude', minutes: 'Minutes per visitor' };
export default function PlaceFields({ value, onChange }) {
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const set = (k, v) => onChange(old => ({ ...old, [k]: v }));
  const locate = () => {
    if (!navigator.geolocation) { setLocationMessage('Location is not supported by this browser.'); return; }
    setLocating(true); setLocationMessage('Getting your current coordinates…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { onChange(old => ({ ...old, lat: coords.latitude.toFixed(6), lng: coords.longitude.toFixed(6) })); setLocationMessage('Coordinates added. Make sure you are physically at the place.'); setLocating(false); },
      () => { setLocationMessage('Could not access your location. Use address lookup or enter coordinates manually.'); setLocating(false); },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };
  const findAddress = async () => {
    const query = [value.area, value.city, value.state, 'India'].filter(Boolean).join(', ');
    if (!value.area.trim() || !value.city.trim() || !value.state.trim()) { setLocationMessage('Enter the address, city and state before looking up coordinates.'); return; }
    setLocating(true); setLocationMessage('Finding this address in India…');
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&country=India&q=${encodeURIComponent(query)}`;
      const response = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('Address lookup is temporarily unavailable.');
      const results = await response.json();
      if (!results.length) throw new Error('No matching location found. Add a more complete address or enter coordinates manually.');
      onChange(old => ({ ...old, lat: Number(results[0].lat).toFixed(6), lng: Number(results[0].lon).toFixed(6) }));
      setLocationMessage(`Coordinates found for: ${results[0].display_name}`);
    } catch (error) { setLocationMessage(error.message); }
    finally { setLocating(false); }
  };
  return <>
    <label className="field"><span>Place type</span><select value={value.type} onChange={e => set('type', e.target.value)}>{['Hospital', 'Clinic', 'Diagnostic Centre', 'Government Office'].map(t => <option key={t}>{t}</option>)}</select></label>
    {Object.entries(labels).map(([k, text]) => <label className="field" key={k}><span>{text}</span><input type={['lat', 'lng', 'minutes'].includes(k) ? 'number' : 'text'} step="any" min={k === 'minutes' ? '0.1' : undefined} value={value[k] ?? ''} onChange={e => set(k, e.target.value)} required /></label>)}
    <div className="place-location-tools">
      <button type="button" className="text-link" onClick={findAddress} disabled={locating}>Find coordinates from address</button>
      <span>or</span>
      <button type="button" className="text-link" onClick={locate} disabled={locating}>Use my current location</button>
    </div>
    <p className="place-location-note">Location is required so visitors can find nearby places. Address lookup searches India; verify the pin before saving.</p>
    {locationMessage && <p className="location-message" role="status">{locationMessage}</p>}
  </>;
}
