import {useState} from 'react';
import {Link,NavLink,Outlet,useNavigate} from 'react-router-dom';
import {Activity,Menu,X,LogOut,UserCircle,LayoutDashboard,UserRound,MapPin,LifeBuoy,Settings,ClipboardList,PanelLeftClose,PanelLeftOpen} from 'lucide-react';
import {useAuth} from '../context/AuthContext';

export function Navbar(){const [open,setOpen]=useState(false);const {user}=useAuth();const links=[['Home','/'],['Features','/#features'],['How It Works','/#how-it-works'],['Contact Us','/contact']];return <header className="navbar"><div className="container nav-inner"><Link to="/" className="brand"><span className="brand-icon"><Activity size={22}/></span><span>Queue<span className="brand-teal">Sense</span><small>TIME, BETTER SPENT</small></span></Link><button className="mobile-toggle" onClick={()=>setOpen(!open)} aria-label="Toggle menu">{open?<X/>:<Menu/>}</button><nav className={open?'nav-links open':'nav-links'}>{links.map(([n,p])=><a key={n} href={p} onClick={()=>setOpen(false)}>{n}</a>)}{user?<><Link to={user.role==='Staff'?'/staff':'/dashboard'} onClick={()=>setOpen(false)}>Dashboard</Link><Link to="/profile" onClick={()=>setOpen(false)}>Profile</Link></>:<><Link to="/login" onClick={()=>setOpen(false)}>Login</Link><Link className="nav-register" to="/register" onClick={()=>setOpen(false)}>Register <span>→</span></Link></>}</nav></div></header>}
export function LandingShell(){return <><Navbar/><Outlet/><Footer/></>}
export function AppShell(){return <><Outlet/><Footer/></>}
export function Footer(){return <footer className="footer"><div className="container footer-grid"><div><Link to="/" className="brand footer-brand"><span className="brand-icon"><Activity size={22}/></span><span>Queue<span className="brand-teal">Sense</span><small>TIME, BETTER SPENT</small></span></Link><p>Less waiting. More living. QueueSense makes waiting-room time more predictable through community-powered updates.</p></div><div><h4>Explore</h4><Link to="/">Home</Link><a href="/#features">Features</a><a href="/#how-it-works">How it works</a></div><div><h4>Account</h4><Link to="/login">Login</Link><Link to="/register">Create account</Link><Link to="/profile">Profile</Link></div><div><h4>Get in touch</h4><a href="mailto:djayavahini@gmail.com">djayavahini@gmail.com</a><span>India</span><span>Mon–Sat · 9 AM–6 PM</span></div></div><div className="container footer-bottom"><span>© 2026 QueueSense. Built for time that matters.</span><span>Privacy · Terms · Accessibility</span></div></footer>}

function WorkspaceSidebar({role,onNavigate}) {
 const staff = role === 'Staff';
 const {logout}=useAuth();
 const nav=useNavigate();
 const links = staff ? [
  {to:'/staff',label:'Overview',icon:LayoutDashboard},
  {to:'/staff#queue',label:'Queue management',icon:ClipboardList},
  {to:'/staff#priority-log',label:'Priority log',icon:ShieldIcon},
  {to:'/profile',label:'My profile',icon:UserRound}
 ] : [
  {to:'/dashboard',label:'Find a place',icon:MapPin},
  {to:'/dashboard#my-queue',label:'My queue',icon:ClipboardList},
  {to:'/dashboard#visit-planner',label:'Leave planner',icon:Activity},
  {to:'/profile',label:'My profile',icon:UserRound}
 ];
 return <aside className="workspace-sidebar"><Link to={staff?'/staff':'/dashboard'} className="sidebar-brand"><span className="brand-icon"><Activity size={21}/></span><span>Queue<span className="brand-teal">Sense</span><small>{staff?'STAFF WORKSPACE':'VISITOR SPACE'}</small></span></Link><div className="sidebar-caption">WORKSPACE</div><nav className="sidebar-nav">{links.map(({to,label,icon:Icon},i)=><NavLink key={label} to={to} end={i===0} className={({isActive})=>`sidebar-link ${isActive?'active':''}`} onClick={onNavigate}><Icon size={18}/><span>{label}</span></NavLink>)}</nav><div className="sidebar-help"><div className="sidebar-help-icon"><LifeBuoy size={17}/></div><b>Need a hand?</b><span>We're here to help you use QueueSense.</span><Link to="/contact">Contact support →</Link></div><div className="sidebar-country"><MapPin size={14}/> India-only place directory</div><button className="sidebar-logout" onClick={async()=>{await logout();nav('/')}}><LogOut size={17}/><span>Log out</span></button></aside>
}
function ShieldIcon(){return <Settings size={18}/>}
export function DashboardLayout(){const {user}=useAuth();const [sidebarOpen,setSidebarOpen]=useState(false);return <><main className="dashboard-wrap"><div className="workspace-layout"><div className={`sidebar-mobile-backdrop ${sidebarOpen?'show':''}`} onClick={()=>setSidebarOpen(false)}/><div className={`workspace-sidebar-wrap ${sidebarOpen?'sidebar-open':''}`}><WorkspaceSidebar role={user?.role} onNavigate={()=>setSidebarOpen(false)}/></div><section className="workspace-main"><div className="container dashboard-top"><div className="dashboard-heading"><button className="sidebar-mobile-toggle" onClick={()=>setSidebarOpen(v=>!v)} aria-label="Toggle dashboard sidebar">{sidebarOpen?<PanelLeftClose size={18}/>:<PanelLeftOpen size={18}/>} <span>Menu</span></button><span className="eyebrow">YOUR WORKSPACE</span><h1>Good day, {user?.name?.split(' ')[0]||'there'} <span>✦</span></h1><p>Here’s what’s happening with your queues today.</p></div><div className="user-pill"><UserCircle size={19}/><span>{user?.role}</span></div></div><Outlet/></section></div></main><Footer/></>}
