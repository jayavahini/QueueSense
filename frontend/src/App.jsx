import { Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from './services/firebase';
import { useAuth } from './context/AuthContext';
import { AppShell, LandingShell, DashboardLayout } from './components/Layout';
import Landing from './pages/Landing';
import { Login, Register } from './pages/AuthPages';
import Contact from './pages/Contact';
import { VisitorDashboard, StaffDashboard } from './pages/Dashboard';
import Profile from './pages/Profile';
import Admin from './pages/Admin';
import NotFound from './pages/NotFound';

function StaffHome() {
  const { user, setUser } = useAuth();
  useEffect(() => {
    if (!user?.id || user.role !== 'Staff') return;
    return onSnapshot(doc(db, 'users', user.id), snap => { if (snap.exists()) setUser({ id: snap.id, ...snap.data() }); });
  }, [user?.id, user?.role, setUser]);
  if (user.assignedPlaces?.length) return <StaffDashboard />;
  return <main className="container dashboard-content"><section className="panel" style={{maxWidth:680,margin:'40px auto',padding:28}}>
    <span className="eyebrow">STAFF WORKSPACE</span><h2>Place assignment pending</h2>
    <p>Your account is ready, but you cannot create a place yourself. An administrator must assign your account to an existing QueueSense place before you can manage its queue.</p>
    {user.requestedPlaceId && <p className="action-feedback">Your requested place is awaiting admin review.</p>}
    <p className="muted">If you have not selected a place during registration, contact the administrator and ask them to assign one.</p>
  </section></main>;
}

function RequireAuth({ role }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) {
    return <Navigate to={user.role === 'Admin' ? '/admin' : user.role === 'Staff' ? '/staff' : '/dashboard'} replace />;
  }
  return <Outlet />;
}

export default function App() {
  const { user, ready } = useAuth();
  if (!ready) return <p className="empty-state" role="status">Loading…</p>;
  const homeForUser = user ? (user.role === 'Admin' ? '/admin' : user.role === 'Staff' ? '/staff' : '/dashboard') : null;

  return (
    <Routes>
      {/* The public navbar is intentionally exclusive to the landing page. */}
      <Route element={<LandingShell />}>
        <Route index element={<Landing />} />
      </Route>

      <Route element={<AppShell />}>
        <Route path="contact" element={<Contact />} />
      </Route>

      {/* Auth screens use their own focused layout, not the landing navbar. */}
      <Route path="login" element={user ? <Navigate to={homeForUser} replace /> : <Login />} />
      <Route path="register" element={user ? <Navigate to={homeForUser} replace /> : <Register />} />

      <Route element={<RequireAuth />}>
        <Route element={<DashboardLayout />}>
          <Route path="profile" element={<Profile />} />
        </Route>
      </Route>

      <Route element={<RequireAuth role="Visitor" />}>
        <Route element={<DashboardLayout />}>
          <Route path="dashboard" element={<VisitorDashboard />} />
        </Route>
      </Route>

      <Route element={<RequireAuth role="Staff" />}>
        <Route element={<DashboardLayout />}>
          <Route path="staff" element={<StaffHome />} />
        </Route>
      </Route>

      <Route element={<RequireAuth role="Admin" />}><Route path="admin" element={<Admin />} /></Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
