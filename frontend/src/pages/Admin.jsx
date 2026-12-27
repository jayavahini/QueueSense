import { useEffect, useMemo, useState } from 'react';
import { onSnapshot, collection, doc, updateDoc, writeBatch, getDocs, getDoc, query, where, serverTimestamp, deleteField } from 'firebase/firestore';
import { db } from '../services/firebase';
import { rows } from '../services/data';
import { useAuth } from '../context/AuthContext';
import { ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from 'recharts';
import { LayoutDashboard, Users, MapPin, Activity, Mail, ClipboardList, UserCheck, BarChart3, ShieldCheck, Star, Search, RefreshCw, LogOut, Building2, Clock3 } from 'lucide-react';
import PlaceFields, { emptyPlace, placeOk } from '../components/PlaceFields';

const TABS = ['Overview', 'Places', 'Staff Assignments', 'Visitors & Staff', 'Queue Monitor', 'Reports & Ratings', 'Activity', 'Messages'];
const ICONS = { Overview: LayoutDashboard, Places: MapPin, 'Staff Assignments': UserCheck, 'Visitors & Staff': Users, 'Queue Monitor': ClipboardList, 'Reports & Ratings': BarChart3, Activity, Messages: Mail };
const COLORS = ['#0d9488', '#1e4e6e', '#f59e0b', '#e0607e', '#7c6fd6'];
const all = name => rows(collection(db, name));
const when = t => t?.toDate?.().toLocaleString('en-IN') ?? '—';
const isActive = e => ['Waiting', 'Called'].includes(e.status);

export default function Admin() {
  const { logout } = useAuth();
  const [tab, setTab] = useState('Overview');
  const [data, setData] = useState(null), [error, setError] = useState(''), [search, setSearch] = useState('');
  const [form, setForm] = useState(emptyPlace), [edit, setEdit] = useState(null), [owner, setOwner] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => {
    const [users, places, queues, entries, messages, ratings, ratingFeedback, audit] = await Promise.all(['users', 'places', 'queues', 'entries', 'contactMessages', 'ratings', 'ratingFeedback', 'audit'].map(all));
    setData({ users, places, queues, entries, messages, ratings, ratingFeedback, audit });
  };
  useEffect(() => {
    let timer;
    const refresh = () => { clearTimeout(timer); timer = setTimeout(() => load().catch(e => setError(e.message)), 350); };
    const names = ['users', 'places', 'queues', 'entries', 'contactMessages', 'ratings', 'ratingFeedback', 'audit'];
    const stops = names.map(n => onSnapshot(collection(db, n), refresh, e => setError(`${n}: ${e.message}`)));
    refresh();
    return () => { clearTimeout(timer); stops.forEach(stop => stop()); };
  }, []);
  const run = async task => { setBusy(true); setError(''); try { await task(); await load(); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const users = data?.users.filter(u => !u.deleted && u.role !== 'Admin') || [];
  const staff = users.filter(u => u.role === 'Staff');
  const visitors = users.filter(u => u.role === 'Visitor');
  const activeEntries = data?.entries.filter(isActive) || [];
  const pendingStaff = staff.filter(u => u.requestedPlaceId && !u.assignedPlaces?.length);
  const unassignedStaff = staff.filter(u => !u.disabled && !u.assignedPlaces?.length && !u.requestedPlaceId);
  const pendingPriority = data?.entries.filter(e => e.priorityRequest?.status === 'Pending') || [];
  const ratings = data?.ratings || [];
  const feedbackByEntry = new Map((data?.ratingFeedback || []).map(r => [r.entryId, r]));
  const averageRating = ratings.length ? (ratings.reduce((s, r) => s + Number(r.stars || 0), 0) / ratings.length).toFixed(1) : '—';

  const save = e => {
    e.preventDefault();
    if (!placeOk(form)) return setError('Complete the place name, full address, city, state, valid latitude and longitude, and minutes per visitor. Use “Find coordinates from address” if you do not know the coordinates.');
    run(async () => {
      const id = edit || doc(collection(db, 'places')).id;
      const { minutes, ...p } = form;
      const batch = writeBatch(db);
      batch.set(doc(db, 'places', id), { ...p, lat: Number(p.lat), lng: Number(p.lng), country: 'India', contact: '', operatingStatus: 'Open', updatedAt: serverTimestamp() }, { merge: true });
      batch.set(doc(db, 'queues', id), { name: 'General', status: 'Open', currentServing: 0, lastToken: 0, stats: {}, serviceSamples: [], accuracySamples: [], averageServiceMinutes: Number(minutes) }, { merge: true });
      if (owner) batch.update(doc(db, 'users', owner), { assignedPlaces: [id], assignmentStatus: 'Assigned', requestedPlaceId: deleteField() });
      await batch.commit();
      setForm(emptyPlace); setEdit(null); setOwner('');
    });
  };
  const removePlace = id => window.confirm('Delete this place and close its active queue?') && run(async () => {
    const batch = writeBatch(db);
    const open = (await getDocs(query(collection(db, 'entries'), where('queueId', '==', id)))).docs.filter(d => isActive(d.data()));
    const lockVisitors = new Set(open.map(d => d.data().visitorId));
    open.forEach(d => {
      batch.update(d.ref, { status: 'Left', closedAt: serverTimestamp() });
      batch.delete(doc(db, 'queues', id, 'line', d.id));
    });
    const lockSnapshots = await Promise.all([...lockVisitors].map(visitorId => getDoc(doc(db, 'locks', visitorId))));
    lockSnapshots.forEach(snap => { if (snap.exists() && snap.data().queueId === id) batch.delete(snap.ref); });
    batch.delete(doc(db, 'places', id)); batch.delete(doc(db, 'queues', id));
    staff.filter(u => u.assignedPlaces?.includes(id)).forEach(u => batch.update(doc(db, 'users', u.id), { assignedPlaces: u.assignedPlaces.filter(x => x !== id), assignmentStatus: 'Unassigned' }));
    await batch.commit();
  });
  const assignStaff = (userId, placeId) => run(async () => {
    await updateDoc(doc(db, 'users', userId), { assignedPlaces: [placeId], assignmentStatus: 'Assigned', requestedPlaceId: deleteField(), assignedAt: serverTimestamp() });
  });
  const toggleUser = u => run(() => updateDoc(doc(db, 'users', u.id), { disabled: !u.disabled }));
  const editUser = u => { const name = window.prompt('Update name', u.name); if (name === null || !name.trim()) return; const phone = window.prompt('Update phone', u.phone || ''); if (phone === null) return; run(() => updateDoc(doc(db, 'users', u.id), { name: name.trim(), phone: phone.trim() })); };
  const patchQueue = (id, status) => run(async () => {
    const batch = writeBatch(db);
    batch.update(doc(db, 'queues', id), { status, updatedAt: serverTimestamp() });
    batch.update(doc(db, 'places', id), { operatingStatus: status });
    await batch.commit();
  });
  const tally = list => Object.entries(list.reduce((t, k) => ({ ...t, [k]: (t[k] || 0) + 1 }), {})).map(([name, value]) => ({ name, value }));
  const days = useMemo(() => [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return { name: d.toLocaleDateString('en-IN', { weekday: 'short' }), value: (data?.entries || []).filter(e => e.entryTime?.toDate?.().toDateString() === d.toDateString()).length }; }), [data]);
  const chart = (title, items, pie = false) => <div className="admin-panel"><h3>{title}</h3>{items.some(i => i.value) ? <ResponsiveContainer width="100%" height={230}>{pie ? <PieChart><Pie data={items} dataKey="value" nameKey="name" innerRadius={52} outerRadius={82}>{items.map((x, i) => <Cell key={x.name} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip /><Legend /></PieChart> : <BarChart data={items}><CartesianGrid strokeDasharray="3 3" stroke="#edf2f4"/><XAxis dataKey="name"/><YAxis allowDecimals={false} width={30}/><Tooltip/><Bar dataKey="value" name="Count" fill={COLORS[0]} radius={[6, 6, 0, 0]}/></BarChart>}</ResponsiveContainer> : <p className="admin-muted">No data recorded yet.</p>}</div>;
  if (!data) return <div className="admin-loading">{error || 'Loading admin workspace…'}</div>;

  return <div className="admin-shell admin-pro">
    <aside className="admin-sidebar"><div className="admin-brand"><span>Queue<em>Sense</em></span><small>ADMIN CONTROL CENTER</small></div><div className="admin-nav-label">MANAGEMENT</div>{TABS.map(t => { const Icon = ICONS[t]; return <button key={t} aria-current={tab === t} onClick={() => setTab(t)}><Icon size={17}/><span>{t}</span>{t === 'Staff Assignments' && pendingStaff.length > 0 && <i>{pendingStaff.length}</i>}</button>; })}<div className="admin-sidebar-bottom"><span><ShieldCheck size={15}/> Administrator access</span><button onClick={logout}><LogOut size={17}/> Log out</button></div></aside>
    <main className="admin-main"><header className="admin-topbar"><div><span className="eyebrow">QUEUESENSE / ADMIN</span><h1>{tab}</h1><p>Monitor places, people and queue operations across your directory.</p></div><button className="admin-refresh" disabled={busy} onClick={() => run(load)}><RefreshCw size={15}/> Refresh</button></header>
      {error && <div className="admin-alert" role="alert">{error}</div>}
      {tab === 'Overview' && <>
        <div className="admin-stat-grid">{[['Registered visitors', visitors.length, Users], ['Staff accounts', staff.length, UserCheck], ['Registered places', data.places.length, Building2], ['Active queue entries', activeEntries.length, Clock3], ['Completed visits', data.entries.filter(e => e.status === 'Completed').length, ClipboardList], ['Pending priority requests', pendingPriority.length, ShieldCheck]].map(([label, value, Icon]) => <div className="admin-stat" key={label}><span><Icon size={18}/></span><small>{label}</small><strong>{value}</strong></div>)}</div>
        <div className="admin-chart-grid">{chart('Visits · last 7 days', days)}{chart('Accounts by role', tally(users.map(u => u.role)), true)}{chart('Visit status', tally(data.entries.map(e => e.status)), true)}{chart('Places by service type', tally(data.places.map(p => p.type)))}</div>
        <div className="admin-panel"><div className="admin-section-head"><div><h3>Needs attention</h3><p>Items that may need administrator action.</p></div></div><div className="admin-attention-grid"><div><b>{pendingStaff.length}</b><span>Staff assignment requests</span><button onClick={() => setTab('Staff Assignments')}>Review requests →</button></div><div><b>{pendingPriority.length}</b><span>Pending priority requests</span><button onClick={() => setTab('Queue Monitor')}>Open queue monitor →</button></div><div><b>{ratings.length}</b><span>Visitor ratings · avg {averageRating}/5</span><button onClick={() => setTab('Reports & Ratings')}>View feedback →</button></div></div></div>
      </>}
      {tab === 'Places' && <div className="admin-content-grid"><section className="admin-panel"><div className="admin-section-head"><div><h3>Place directory</h3><p>{data.places.length} registered India locations</p></div><label className="admin-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search places or city"/></label></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Place</th><th>Type / Location</th><th>Queue</th><th>Actions</th></tr></thead><tbody>{data.places.filter(p => `${p.name} ${p.type} ${p.city} ${p.state}`.toLowerCase().includes(search.toLowerCase())).map(p => <tr key={p.id}><td><b>{p.name}</b><small>{p.id}</small></td><td>{p.type}<small>{p.city}, {p.state}</small></td><td><span className={`admin-status ${data.queues.find(q => q.id === p.id)?.status === 'Open' ? 'open' : 'paused'}`}>{data.queues.find(q => q.id === p.id)?.status || 'No queue'}</span></td><td><div className="admin-actions"><button onClick={() => { setEdit(p.id); setForm({ ...emptyPlace, name: p.name, type: p.type, area: p.area, city: p.city, state: p.state, lat: p.lat, lng: p.lng, minutes: data.queues.find(q => q.id === p.id)?.averageServiceMinutes ?? '' }); setOwner(''); window.scrollTo({top:0,behavior:'smooth'}); }}>Edit</button><button className="danger" onClick={() => removePlace(p.id)}>Delete</button></div></td></tr>)}</tbody></table></div></section>
        <section className="admin-panel admin-place-form"><h3>{edit ? 'Edit place' : 'Add a new place'}</h3><p>Only administrators can add or edit directory locations.</p><form className="auth-form" onSubmit={save}><PlaceFields value={form} onChange={setForm}/><label className="field"><span>Assign staff (optional)</span><select value={owner} onChange={e => setOwner(e.target.value)}><option value="">No staff assignment</option>{staff.filter(u => !u.disabled && !u.assignedPlaces?.length).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label><button className="btn" disabled={busy} type="submit">{edit ? 'Save place changes' : 'Add place'}</button>{edit && <button type="button" className="text-link" onClick={() => {setEdit(null);setForm(emptyPlace);}}>Cancel editing</button>}</form></section></div>}
      {tab === 'Staff Assignments' && <section className="admin-panel"><div className="admin-section-head"><div><h3>Staff assignment requests</h3><p>Staff select an existing place during registration. Review and approve their assignment here.</p></div></div>{pendingStaff.length === 0 && <p className="admin-muted">No pending staff assignments.</p>}{pendingStaff.map(u => <div className="admin-request-row" key={u.id}><div><b>{u.name}</b><small>{u.email} · {u.phone}</small><span>Requested: {data.places.find(p => p.id === u.requestedPlaceId)?.name || 'Place no longer exists'}</span></div><div><select id={`assign-${u.id}`} defaultValue={u.requestedPlaceId}><option value="">Choose place</option>{data.places.map(p => <option key={p.id} value={p.id}>{p.name} · {p.city}</option>)}</select><button className="btn" disabled={busy} onClick={() => {const el=document.getElementById(`assign-${u.id}`);if(el?.value)assignStaff(u.id,el.value);}}>Approve & assign</button></div></div>)}{unassignedStaff.length > 0 && <><h3 className="admin-subheading">Unassigned staff accounts</h3>{unassignedStaff.map(u => <div className="admin-request-row" key={u.id}><div><b>{u.name}</b><small>{u.email}</small><span>No place requested during registration.</span></div><div><select id={`assign-free-${u.id}`} defaultValue=""><option value="">Choose place</option>{data.places.map(p => <option key={p.id} value={p.id}>{p.name} · {p.city}</option>)}</select><button className="btn" disabled={busy} onClick={() => {const el=document.getElementById(`assign-free-${u.id}`);if(el?.value)assignStaff(u.id,el.value);}}>Assign staff</button></div></div>)}</>}</section>}
      {tab === 'Visitors & Staff' && <section className="admin-panel"><div className="admin-section-head"><div><h3>Account directory</h3><p>Manage access to QueueSense.</p></div><label className="admin-search"><Search size={15}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name or email"/></label></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Name</th><th>Role</th><th>Contact</th><th>Assigned place</th><th>Status</th><th>Action</th></tr></thead><tbody>{users.filter(u => `${u.name} ${u.email}`.toLowerCase().includes(search.toLowerCase())).map(u => <tr key={u.id}><td><b>{u.name}</b><small>{u.email}</small></td><td>{u.role}</td><td>{u.phone || '—'}</td><td>{(u.assignedPlaces || []).map(id => data.places.find(p => p.id === id)?.name || id).join(', ') || '—'}</td><td><span className={`admin-status ${u.disabled ? 'paused' : 'open'}`}>{u.disabled ? 'Blocked' : 'Active'}</span></td><td><div className="admin-actions"><button className="admin-action-link" disabled={busy} onClick={() => editUser(u)}>Edit</button><button className="admin-action-link" disabled={busy} onClick={() => toggleUser(u)}>{u.disabled ? 'Unblock' : 'Block'}</button><button className="admin-action-link" disabled={busy} onClick={() => window.confirm(`Remove ${u.name} from the active directory?`) && run(() => updateDoc(doc(db, 'users', u.id), { disabled: true, deleted: true }))}>Remove</button></div></td></tr>)}</tbody></table></div></section>}
      {tab === 'Queue Monitor' && <section className="admin-panel"><div className="admin-section-head"><div><h3>Live queue monitoring</h3><p>Monitor active tokens and pause or reopen any registered queue.</p></div></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Place / Queue</th><th>Waiting</th><th>Called</th><th>Priority pending</th><th>Queue status</th><th>Control</th></tr></thead><tbody>{data.places.map(p => {const q=data.queues.find(x=>x.id===p.id);const entries=data.entries.filter(e=>e.queueId===p.id&&isActive(e));return <tr key={p.id}><td><b>{p.name}</b><small>{p.city}, {p.state}</small></td><td>{entries.filter(e=>e.status==='Waiting').length}</td><td>{entries.filter(e=>e.status==='Called').length}</td><td>{entries.filter(e=>e.priorityRequest?.status==='Pending').length}</td><td><span className={`admin-status ${q?.status==='Open'?'open':'paused'}`}>{q?.status || 'Missing'}</span></td><td><button className="admin-action-link" disabled={busy||!q} onClick={()=>patchQueue(p.id,q.status==='Open'?'Paused':'Open')}>{q?.status==='Open'?'Pause queue':'Open queue'}</button></td></tr>})}</tbody></table></div><h3 className="admin-subheading">Active visitor entries</h3><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Token</th><th>Visitor</th><th>Place</th><th>Status</th><th>Priority</th><th>Joined</th></tr></thead><tbody>{activeEntries.sort((a,b)=>(b.entryTime?.seconds||0)-(a.entryTime?.seconds||0)).map(e=><tr key={e.id}><td><b>{e.token}</b></td><td>{e.visitorName}</td><td>{e.placeName}</td><td>{e.status}</td><td>{e.priorityRequest?.status || (e.priority ? 'Approved' : '—')}</td><td>{when(e.entryTime)}</td></tr>)}</tbody></table>{activeEntries.length===0&&<p className="admin-muted">No active queue entries.</p>}</div></section>}
      {tab === 'Reports & Ratings' && <><div className="admin-stat-grid compact">{[['Total visits', data.entries.length], ['Average visitor rating', `${averageRating}/5`], ['Reviews received', ratings.length], ['Priority requests', data.entries.filter(e => e.priorityRequest).length]].map(([n,v])=><div className="admin-stat" key={n}><small>{n}</small><strong>{v}</strong></div>)}</div><div className="admin-panel"><h3>Visitor feedback</h3><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Place</th><th>Staff member</th><th>Rating</th><th>Visitor</th><th>Feedback</th><th>Date</th></tr></thead><tbody>{[...ratings].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)).map(r=>{const feedback=feedbackByEntry.get(r.entryId);return <tr key={r.id}><td>{r.placeName}</td><td>{r.staffName || 'Staff not recorded'}</td><td><b><Star size={14} fill="#f5b942"/> {r.stars}/5</b></td><td>{users.find(u=>u.id===feedback?.visitorId)?.name || 'Visitor'}</td><td>{feedback?.feedback || '—'}</td><td>{when(r.createdAt)}</td></tr>})}</tbody></table>{ratings.length===0&&<p className="admin-muted">No visitor ratings have been submitted yet.</p>}</div></div></>}
      {tab === 'Activity' && <section className="admin-panel"><h3>Recent queue activity</h3><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Visitor</th><th>Place</th><th>Token</th><th>Status</th><th>Time</th></tr></thead><tbody>{[...data.entries].sort((a,b)=>(b.entryTime?.seconds||0)-(a.entryTime?.seconds||0)).slice(0,100).map(e=><tr key={e.id}><td>{e.visitorName}</td><td>{e.placeName}</td><td>{e.token}</td><td>{e.status}</td><td>{when(e.entryTime)}</td></tr>)}</tbody></table></div><h3 className="admin-subheading">Staff action log</h3><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Staff ID</th><th>Action</th><th>Queue</th><th>Time</th></tr></thead><tbody>{[...data.audit].sort((a,b)=>(b.at?.seconds||0)-(a.at?.seconds||0)).slice(0,50).map(a=><tr key={a.id}><td>{a.staffId}</td><td>{a.action}</td><td>{a.queueId}</td><td>{when(a.at)}</td></tr>)}</tbody></table></div></section>}
      {tab === 'Messages' && <section className="admin-panel"><h3>Contact messages</h3>{data.messages.length===0&&<p className="admin-muted">No messages received.</p>}{[...data.messages].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)).map(m=><article className="admin-message" key={m.id}><div><b>{m.subject}</b><small>{m.name} · {m.email} · {when(m.createdAt)}</small></div><p>{m.message}</p></article>)}</section>}
    </main>
  </div>;
}
