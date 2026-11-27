import React, { useEffect, useMemo, useState } from "react";
import {
  Activity, AlertCircle, AlertTriangle, ArrowDownRight, ArrowRight,
  ArrowUpRight, BarChart3, Bell, Check, CheckCircle2, ChevronDown,
  ChevronRight, CircleHelp, Clock3, Cloud, CloudOff, Download,
  LayoutDashboard, MapPin, Menu, Package, PackageCheck, RefreshCw,
  Search, Settings, ShieldAlert, Signal, SlidersHorizontal, Sparkles,
  Truck, Wifi, WifiOff, X, Zap
} from "lucide-react";
import "./App.css";

const CITIES = ["Dubai", "Abu Dhabi", "Sharjah"];
const FIRST_NAMES = ["Aarav", "Maya", "Omar", "Lina", "Zayd", "Sara", "Rohan", "Noor", "Adam", "Leila", "Kabir", "Mariam", "Yusuf", "Aisha", "Ibrahim"];
const AREAS = {
  Dubai: ["Business Bay", "JLT", "Al Barsha", "Deira", "Dubai Marina", "Downtown"],
  "Abu Dhabi": ["Al Reem Island", "Khalidiya", "Mussafah", "Al Zahiyah", "Yas Island"],
  Sharjah: ["Al Majaz", "Al Nahda", "Muwaileh", "Al Khan", "University City"]
};
const STATUSES = ["Pending", "In Transit", "Completed", "Delayed"];
const STORAGE_KEY = "swiftroute-demo-v1";

function seeded(n, min, max) {
  const x = Math.sin(n * 9301 + 49297) * 233280;
  return Math.floor((x - Math.floor(x)) * (max - min + 1)) + min;
}

function createDeliveries() {
  return Array.from({ length: 500 }, (_, i) => {
    const city = CITIES[i % 3];
    const driverIndex = i % 15;
    const status = i % 19 === 0 ? "Delayed" : i % 5 === 0 ? "Completed" : i % 3 === 0 ? "Pending" : "In Transit";
    const distance = seeded(i + 2, 2, 38);
    const minutesLeft = seeded(i + 8, 12, 180);
    const workload = seeded(driverIndex + 11, 12, 42);
    const stationary = i % 37 === 0 ? seeded(i + 30, 25, 65) : 0;
    const addressIssue = i % 53 === 0;
    const risk = Math.min(98, Math.max(5,
      Math.round((distance * 1.15) + (workload * 0.75) + (stationary * 0.7) +
      (addressIssue ? 24 : 0) - (minutesLeft * 0.18) + (status === "Delayed" ? 28 : 0))
    ));
    return {
      id: `SR${String(1001 + i).padStart(4, "0")}`,
      customer: `${FIRST_NAMES[i % FIRST_NAMES.length]} ${["Khan", "Patel", "Ali", "Thomas", "Hassan", "Sharma"][i % 6]}`,
      city,
      area: AREAS[city][i % AREAS[city].length],
      driverId: `D${String(driverIndex + 1).padStart(2, "0")}`,
      driver: FIRST_NAMES[driverIndex],
      status,
      distance,
      minutesLeft,
      workload,
      stationary,
      addressIssue,
      risk,
      eta: `${Math.floor(minutesLeft / 60)}h ${minutesLeft % 60}m`,
      updatedAt: Date.now()
    };
  });
}

function initialData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.deliveries?.length) return saved;
  } catch {}
  return { deliveries: createDeliveries(), queue: [], conflicts: [] };
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("IndexedDB unavailable"));
    const request = indexedDB.open("SwiftRouteDB", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("state")) db.createObjectStore("state");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function loadState() {
  try {
    const db = await openDB();
    const value = await new Promise((resolve, reject) => {
      const tx = db.transaction("state", "readonly");
      const req = tx.objectStore("state").get("app");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (value?.deliveries?.length) return value;
  } catch {}
  return initialData();
}

async function saveState(value) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("state", "readwrite");
      tx.objectStore("state").put(value, "app");
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {}
}

const navItems = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "deliveries", label: "Deliveries", icon: Package },
  { id: "intelligence", label: "Intelligence", icon: Sparkles },
  { id: "driver", label: "Driver mode", icon: Truck },
  { id: "sync", label: "Sync centre", icon: RefreshCw },
  { id: "simulator", label: "What-if simulator", icon: Activity }
];

function riskLabel(risk) {
  if (risk >= 70) return "High";
  if (risk >= 45) return "Medium";
  return "Low";
}
function riskClass(risk) {
  return risk >= 70 ? "high" : risk >= 45 ? "medium" : "low";
}
function statusClass(status) {
  return status.toLowerCase().replace(" ", "-");
}
function explanation(delivery) {
  const reasons = [];
  if (delivery.distance >= 25) reasons.push("long remaining distance");
  if (delivery.workload >= 32) reasons.push("high driver workload");
  if (delivery.stationary >= 25) reasons.push(`${delivery.stationary} minutes stationary`);
  if (delivery.addressIssue) reasons.push("incomplete address information");
  if (delivery.status === "Delayed") reasons.push("already marked delayed");
  if (!reasons.length) reasons.push("limited time remaining against the delivery estimate");
  return reasons.slice(0, 2).join(" and ");
}
function recommendation(d) {
  if (d.addressIssue) return "Contact the customer to confirm the address.";
  if (d.stationary >= 25) return "Contact the driver and check for a route obstruction.";
  if (d.workload >= 32) return "Review workload and consider redistributing nearby stops.";
  if (d.risk >= 70) return "Prioritise this delivery and notify the customer if needed.";
  if (d.risk >= 45) return "Monitor progress and check again shortly.";
  return "No intervention needed. Continue monitoring.";
}

function IconButton({ children, onClick, title, className = "" }) {
  return <button className={`icon-button ${className}`} onClick={onClick} title={title}>{children}</button>;
}

function App() {
  const [data, setData] = useState({ deliveries: [], queue: [], conflicts: [] });
  const [loaded, setLoaded] = useState(false);
  const [page, setPage] = useState("overview");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [cityFilter, setCityFilter] = useState("All cities");
  const [selectedDriver, setSelectedDriver] = useState("D01");
  const [simOffline, setSimOffline] = useState(false);
  const [realOnline, setRealOnline] = useState(navigator.onLine);
  const [toast, setToast] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [lastSync, setLastSync] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [simDriver, setSimDriver] = useState("D07");
  const [simulation, setSimulation] = useState(false);

  const isOnline = realOnline && !simOffline;

  useEffect(() => {
    loadState().then((saved) => {
      setData(saved);
      setLoaded(true);
    });
    const online = () => setRealOnline(true);
    const offline = () => setRealOnline(false);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, []);

  useEffect(() => {
    if (loaded) saveState(data);
  }, [data, loaded]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const deliveries = data.deliveries;
  const pending = deliveries.filter(d => d.status === "Pending").length;
  const completed = deliveries.filter(d => d.status === "Completed").length;
  const delayed = deliveries.filter(d => d.status === "Delayed").length;
  const atRisk = deliveries.filter(d => d.status !== "Completed" && d.risk >= 70).length;
  const onTimeRate = Math.round((completed / Math.max(1, deliveries.length)) * 100);
  const highRisk = useMemo(() => deliveries.filter(d => d.status !== "Completed" && d.risk >= 70).sort((a,b) => b.risk-a.risk), [deliveries]);

  const filteredDeliveries = useMemo(() => deliveries.filter(d => {
    const matchesQuery = `${d.id} ${d.customer} ${d.driver} ${d.driverId} ${d.area} ${d.city}`.toLowerCase().includes(query.toLowerCase());
    const matchesStatus = filter === "All" || d.status === filter;
    const matchesCity = cityFilter === "All cities" || d.city === cityFilter;
    return matchesQuery && matchesStatus && matchesCity;
  }), [deliveries, query, filter, cityFilter]);

  const driverDeliveries = deliveries.filter(d => d.driverId === selectedDriver && d.status !== "Completed");
  const selectedDriverName = deliveries.find(d => d.driverId === selectedDriver)?.driver || "Driver";
  const queuedCount = data.queue.length;

  function updateDelivery(id, status, note = "") {
    const delivery = deliveries.find(d => d.id === id);
    if (!delivery) return;
    const updated = { ...delivery, status, updatedAt: Date.now(), note };
    setData(prev => ({
      ...prev,
      deliveries: prev.deliveries.map(d => d.id === id ? updated : d),
      queue: [...prev.queue, { id: `UP-${Date.now()}-${Math.random().toString(16).slice(2,6)}`, deliveryId: id, status, note, createdAt: Date.now(), baseUpdatedAt: delivery.updatedAt }]
    }));
    setToast(`${id} updated locally. ${isOnline ? "Ready to sync." : "Saved for later sync."}`);
  }

  function syncUpdates() {
    if (!isOnline) {
      setToast("You're offline. Updates remain safely queued.");
      return;
    }
    if (!queuedCount) {
      setToast("Everything is already synchronised.");
      return;
    }
    setSyncing(true);
    setTimeout(() => {
      setData(prev => ({ ...prev, queue: [] }));
      setLastSync(new Date());
      setSyncing(false);
      setToast(`${queuedCount} update${queuedCount === 1 ? "" : "s"} cleared from the demo sync queue.`);
    }, 900);
  }

  function resetDemo() {
    const fresh = { deliveries: createDeliveries(), queue: [], conflicts: [] };
    setData(fresh);
    setToast("Demo data has been reset.");
  }

  function exportCSV() {
    const headers = ["ID","Customer","City","Area","Driver","Status","Risk","Distance_km","Minutes_left"];
    const rows = deliveries.map(d => [d.id,d.customer,d.city,d.area,d.driverId,d.status,d.risk,d.distance,d.minutesLeft]);
    const csv = [headers, ...rows].map(row => row.map(v => `"${String(v).replaceAll('"','""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = "swiftroute-deliveries.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  const drivers = Array.from({ length: 15 }, (_, i) => {
    const id = `D${String(i + 1).padStart(2, "0")}`;
    const own = deliveries.filter(d => d.driverId === id);
    return { id, name: own[0]?.driver || FIRST_NAMES[i], total: own.length, active: own.filter(d => d.status !== "Completed").length, delayed: own.filter(d => d.status === "Delayed").length };
  });

  const pageTitle = navItems.find(n => n.id === page)?.label || "Overview";

  if (!loaded) return <div className="loading-screen"><div className="brand-mark"><Package size={25}/></div><h2>Loading SwiftRoute Sentinel</h2><p>Preparing your operations workspace...</p></div>;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><Package size={21}/></div>
          <div><div className="brand-name">SwiftRoute</div><div className="brand-sub">SENTINEL OPERATIONS</div></div>
          <IconButton className="mobile-close" onClick={() => setMobileNav(false)} title="Close menu"><X size={18}/></IconButton>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="nav-list">
          {navItems.map(item => {
            const I = item.icon;
            return <button key={item.id} className={`nav-item ${page === item.id ? "active" : ""}`} onClick={() => { setPage(item.id); setMobileNav(false); }}>
              <I size={18}/><span>{item.label}</span>
              {item.id === "sync" && queuedCount > 0 && <span className="nav-count">{queuedCount}</span>}
            </button>;
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className={`connection-card ${isOnline ? "connected" : "disconnected"}`}>
            {isOnline ? <Wifi size={16}/> : <WifiOff size={16}/>}
            <div><strong>{isOnline ? "System online" : "Offline mode"}</strong><span>{queuedCount} pending update{queuedCount === 1 ? "" : "s"}</span></div>
          </div>
          <button className="nav-item" onClick={resetDemo}><Settings size={18}/><span>Reset demo data</span></button>
          <div className="profile"><div className="avatar">OP</div><div><strong>Operations team</strong><span>SwiftRoute admin</span></div></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <IconButton className="mobile-menu" onClick={() => setMobileNav(true)} title="Open menu"><Menu size={20}/></IconButton>
            <div><div className="breadcrumb">SwiftRoute <ChevronRight size={13}/> {pageTitle}</div><h1>{pageTitle}</h1></div>
          </div>
          <div className="topbar-actions">
            <div className={`network-pill ${isOnline ? "online" : "offline"}`}>
              {isOnline ? <Wifi size={14}/> : <WifiOff size={14}/>}
              <span>{isOnline ? "Online" : "Offline"}</span>
            </div>
            <button className={`simulate-toggle ${simOffline ? "toggle-on" : ""}`} onClick={() => { setSimOffline(v => !v); setToast(!simOffline ? "Offline simulation enabled." : "Offline simulation disabled."); }}>
              <span className="toggle-dot"></span>{simOffline ? "Go online" : "Simulate offline"}
            </button>
            <IconButton title="Notifications" onClick={() => setPage("intelligence")}><Bell size={18}/></IconButton>
          </div>
        </header>

        <div className="page-content">
          {page === "overview" && <Overview deliveries={deliveries} drivers={drivers} pending={pending} completed={completed} delayed={delayed} atRisk={atRisk} onTimeRate={onTimeRate} highRisk={highRisk} go={setPage}/>}
          {page === "deliveries" && <DeliveriesPage items={filteredDeliveries} query={query} setQuery={setQuery} filter={filter} setFilter={setFilter} cityFilter={cityFilter} setCityFilter={setCityFilter} exportCSV={exportCSV} updateDelivery={updateDelivery}/>}
          {page === "intelligence" && <IntelligencePage items={highRisk} all={deliveries}/>}
          {page === "driver" && <DriverPage drivers={drivers} selectedDriver={selectedDriver} setSelectedDriver={setSelectedDriver} items={driverDeliveries} updateDelivery={updateDelivery} isOnline={isOnline} queuedCount={queuedCount}/>}
          {page === "sync" && <SyncPage queue={data.queue} isOnline={isOnline} syncing={syncing} syncUpdates={syncUpdates} lastSync={lastSync} conflicts={data.conflicts}/>}
          {page === "simulator" && <SimulatorPage drivers={drivers} deliveries={deliveries} simDriver={simDriver} setSimDriver={setSimDriver} simulation={simulation} setSimulation={setSimulation}/>}
        </div>
        <footer className="footer"><span>SwiftRoute Sentinel <span className="footer-dot">·</span> Prototype environment</span><span>All delivery records are fictional synthetic data</span></footer>
      </main>
      {mobileNav && <div className="mobile-scrim" onClick={() => setMobileNav(false)}></div>}
      {toast && <div className="toast"><CheckCircle2 size={17}/>{toast}<button onClick={() => setToast("")}><X size={15}/></button></div>}
    </div>
  );
}

function PageIntro({ eyebrow, title, description, action }) {
  return <div className="page-intro"><div><div className="eyebrow">{eyebrow}</div><h2>{title}</h2><p>{description}</p></div>{action}</div>;
}
function MetricCard({ label, value, change, icon: I, tone = "blue", note }) {
  return <div className="metric-card"><div className="metric-top"><span>{label}</span><div className={`metric-icon ${tone}`}><I size={18}/></div></div><div className="metric-value">{value}</div><div className="metric-foot"><span className="metric-change">{change}</span><span>{note}</span></div></div>;
}
function Overview({ deliveries, drivers, pending, completed, delayed, atRisk, onTimeRate, highRisk, go }) {
  const cityData = CITIES.map(city => {
    const list = deliveries.filter(d => d.city === city);
    return { city, total: list.length, completed: list.filter(d => d.status === "Completed").length, delayed: list.filter(d => d.status === "Delayed").length };
  });
  const maxCity = Math.max(...cityData.map(c => c.total));
  return <>
    <PageIntro eyebrow="LIVE OPERATIONS SNAPSHOT" title="Good morning, operations team" description="Here's what's happening across your delivery network today." action={<button className="button secondary" onClick={() => go("deliveries")}><Package size={16}/> View deliveries</button>}/>
    <div className="metrics-grid">
      <MetricCard label="Total deliveries" value="500" change="Across 3 cities" note="Today's workload" icon={Package} tone="blue"/>
      <MetricCard label="At-risk deliveries" value={atRisk} change={atRisk > 0 ? "Needs attention" : "All clear"} note="Risk score ≥ 70" icon={ShieldAlert} tone="red"/>
      <MetricCard label="Completed" value={completed} change={`${onTimeRate}% of total`} note="Delivery progress" icon={PackageCheck} tone="green"/>
      <MetricCard label="Delayed" value={delayed} change="Requires review" note={`${pending} still pending`} icon={Clock3} tone="amber"/>
    </div>
    <div className="overview-grid">
      <section className="panel city-panel">
        <div className="panel-heading"><div><h3>City performance</h3><p>Delivery volume across operating regions</p></div><span className="live-label"><span></span> LIVE DATA</span></div>
        <div className="city-list">{cityData.map(c => <div className="city-row" key={c.city}><div className="city-info"><strong>{c.city}</strong><span>{c.total} deliveries · {c.completed} completed</span></div><div className="city-bar-wrap"><div className="city-bar"><span style={{width:`${c.total/maxCity*100}%`}}></span></div><b>{Math.round(c.completed/c.total*100)}%</b></div></div>)}</div>
        <div className="panel-note"><Activity size={15}/> City totals are generated from the current synthetic delivery dataset.</div>
      </section>
      <section className="panel driver-panel">
        <div className="panel-heading"><div><h3>Driver workload</h3><p>Active deliveries by driver</p></div><button className="text-button" onClick={() => go("simulator")}>Rebalance <ArrowRight size={14}/></button></div>
        <div className="driver-mini-list">{drivers.slice(0,5).map(d => <div className="driver-mini" key={d.id}><div className="avatar small">{d.name.slice(0,1)}</div><div className="driver-mini-name"><strong>{d.name}</strong><span>{d.id}</span></div><div className="driver-mini-bar"><span style={{width:`${d.active/Math.max(...drivers.map(x=>x.active))*100}%`}}></span></div><b>{d.active}</b></div>)}</div>
        <div className="panel-note"><Truck size={15}/> 15 drivers currently registered</div>
      </section>
    </div>
    <section className="panel exceptions-panel">
      <div className="panel-heading"><div><h3>Priority exceptions</h3><p>Deliveries that may need immediate intervention</p></div><button className="text-button" onClick={() => go("intelligence")}>View all alerts <ArrowRight size={14}/></button></div>
      <div className="table-wrap"><table><thead><tr><th>DELIVERY</th><th>DESTINATION</th><th>DRIVER</th><th>RISK</th><th>RECOMMENDED ACTION</th></tr></thead><tbody>
        {highRisk.slice(0,5).map(d => <tr key={d.id}><td><strong>{d.id}</strong><span className="sub-cell">{d.customer}</span></td><td>{d.area}, {d.city}</td><td>{d.driver}</td><td><span className={`risk-badge ${riskClass(d.risk)}`}>{d.risk}% · {riskLabel(d.risk)}</span></td><td className="action-cell">{recommendation(d)}</td></tr>)}
        {!highRisk.length && <tr><td colSpan="5" className="empty-cell">No high-risk deliveries at the moment.</td></tr>}
      </tbody></table></div>
    </section>
  </>;
}

function DeliveriesPage({ items, query, setQuery, filter, setFilter, cityFilter, setCityFilter, exportCSV, updateDelivery }) {
  return <>
    <PageIntro eyebrow="DELIVERY MANAGEMENT" title="All deliveries" description="Search, filter and manage the delivery records in your network." action={<button className="button secondary" onClick={exportCSV}><Download size={16}/> Export CSV</button>}/>
    <div className="panel table-panel">
      <div className="table-toolbar"><div className="search-box"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search ID, customer, driver or area..."/></div><div className="filter-controls"><select value={filter} onChange={e=>setFilter(e.target.value)}><option>All</option>{STATUSES.map(s=><option key={s}>{s}</option>)}</select><select value={cityFilter} onChange={e=>setCityFilter(e.target.value)}><option>All cities</option>{CITIES.map(c=><option key={c}>{c}</option>)}</select></div></div>
      <div className="results-count">Showing <strong>{items.length}</strong> delivery records</div>
      <div className="table-wrap"><table><thead><tr><th>DELIVERY</th><th>DESTINATION</th><th>DRIVER</th><th>STATUS</th><th>RISK</th><th>UPDATE STATUS</th></tr></thead><tbody>
        {items.slice(0,100).map(d=><tr key={d.id}><td><strong>{d.id}</strong><span className="sub-cell">{d.customer}</span></td><td>{d.area}<span className="sub-cell">{d.city}</span></td><td>{d.driver}<span className="sub-cell">{d.driverId}</span></td><td><span className={`status-badge ${statusClass(d.status)}`}>{d.status}</span></td><td><span className={`risk-badge ${riskClass(d.risk)}`}>{d.risk}%</span></td><td><select className="row-select" value={d.status} onChange={e=>updateDelivery(d.id,e.target.value)}><option>Pending</option><option>In Transit</option><option>Completed</option><option>Delayed</option></select></td></tr>)}
        {!items.length && <tr><td colSpan="6" className="empty-cell">No deliveries match your search.</td></tr>}
      </tbody></table></div>
      {items.length>100 && <div className="table-end-note">Showing first 100 results. Refine your search to find a specific delivery.</div>}
    </div>
  </>;
}

function IntelligencePage({ items, all }) {
  return <>
    <PageIntro eyebrow="PREDICTIVE OPERATIONS" title="Delivery intelligence" description="A transparent risk-scoring model highlights deliveries that may need attention."/>
    <div className="intelligence-summary"><div className="intel-summary-icon"><Sparkles size={22}/></div><div><strong>How the risk score works</strong><p>Each delivery receives a 0–100 heuristic risk score based on remaining distance, driver workload, time remaining, stationary duration and address quality. This is a decision-support prototype, not a trained predictive model.</p></div></div>
    <div className="intel-stats"><div><span>High risk</span><strong className="red-text">{items.length}</strong></div><div><span>Medium risk</span><strong className="amber-text">{all.filter(d=>d.status!=="Completed"&&d.risk>=45&&d.risk<70).length}</strong></div><div><span>Low risk</span><strong className="green-text">{all.filter(d=>d.status!=="Completed"&&d.risk<45).length}</strong></div></div>
    <div className="alert-list">{items.slice(0,35).map(d=><article className="alert-card" key={d.id}><div className="alert-card-top"><div><span className="risk-badge high">HIGH RISK · {d.risk}%</span><h3>{d.id} <span>· {d.customer}</span></h3><p><MapPin size={13}/> {d.area}, {d.city} <span className="bullet">·</span> Driver {d.driverId}</p></div><div className="alert-icon"><AlertTriangle size={19}/></div></div><div className="alert-reason"><strong>Why flagged:</strong> {explanation(d)}.</div><div className="alert-recommendation"><Sparkles size={15}/><span><strong>Suggested action:</strong> {recommendation(d)}</span></div></article>)}</div>
    {items.length>35&&<p className="muted center">Showing the 35 highest-risk deliveries.</p>}
  </>;
}

function DriverPage({ drivers, selectedDriver, setSelectedDriver, items, updateDelivery, isOnline, queuedCount }) {
  const [notes,setNotes]=useState({});
  return <>
    <PageIntro eyebrow="DRIVER WORKSPACE" title="Driver mode" description="A simplified, mobile-friendly view of assigned deliveries. Updates are saved locally, including while offline."/>
    <div className="driver-controls panel"><div><label className="field-label">SELECT DRIVER</label><select value={selectedDriver} onChange={e=>setSelectedDriver(e.target.value)}>{drivers.map(d=><option key={d.id} value={d.id}>{d.name} · {d.id}</option>)}</select></div><div className="driver-connect"><span className={`connection-dot ${isOnline?"green":"amber"}`}></span><span>{isOnline?"Connected":"Working offline"}</span><span className="muted">· {queuedCount} queued updates</span></div></div>
    <div className="driver-welcome"><div className="driver-welcome-avatar">{drivers.find(d=>d.id===selectedDriver)?.name.slice(0,1)}</div><div><span>GOOD DAY</span><h2>{drivers.find(d=>d.id===selectedDriver)?.name}</h2><p>{items.length} active deliveries assigned to you</p></div><div className="driver-welcome-stat"><strong>{items.filter(d=>d.status==="Completed").length}</strong><span>Completed today</span></div></div>
    <div className="driver-delivery-list">{items.map(d=><article className="driver-delivery panel" key={d.id}><div className="driver-delivery-heading"><div><span className="eyebrow">{d.id}</span><h3>{d.customer}</h3></div><span className={`status-badge ${statusClass(d.status)}`}>{d.status}</span></div><div className="driver-address"><MapPin size={16}/><div><strong>{d.area}, {d.city}</strong><span>{d.distance} km estimated distance · {d.eta} remaining</span></div></div><label className="field-label" htmlFor={`note-${d.id}`}>DELIVERY NOTE (OPTIONAL)</label><input id={`note-${d.id}`} className="note-input" value={notes[d.id]||""} onChange={e=>setNotes(p=>({...p,[d.id]:e.target.value}))} placeholder="e.g. Left with reception"/>
      <div className="driver-actions"><button className="button secondary" onClick={()=>updateDelivery(d.id,"Delayed",notes[d.id]||"Delivery attempt unsuccessful")}><AlertCircle size={15}/> Failed attempt</button><button className="button primary" onClick={()=>updateDelivery(d.id,"Completed",notes[d.id]||"Delivered successfully")}><Check size={15}/> Mark delivered</button></div></article>)}
      {!items.length&&<div className="empty-state panel"><PackageCheck size={30}/><h3>All caught up!</h3><p>You have no remaining assigned deliveries.</p></div>}
    </div>
  </>;
}

function SyncPage({ queue, isOnline, syncing, syncUpdates, lastSync, conflicts }) {
  return <>
    <PageIntro eyebrow="OFFLINE-FIRST INFRASTRUCTURE" title="Synchronisation centre" description="Track locally saved updates and synchronise them when connectivity is available." action={<button className="button primary" onClick={syncUpdates} disabled={!isOnline||syncing||!queue.length}>{syncing?<RefreshCw className="spin" size={16}/>:<RefreshCw size={16}/>} {syncing?"Synchronising...":"Sync now"}</button>}/>
    <div className="sync-status-grid"><div className="panel sync-status-card"><div className={`sync-large-icon ${isOnline?"green":"amber"}`}>{isOnline?<Cloud size={24}/>:<CloudOff size={24}/>}</div><span>NETWORK STATUS</span><strong>{isOnline?"Connected":"Offline"}</strong><p>{isOnline?"Your browser can reach the network.":"Updates will remain on this device until you reconnect."}</p></div><div className="panel sync-status-card"><div className="sync-large-icon blue"><RefreshCw size={24}/></div><span>PENDING UPDATES</span><strong>{queue.length}</strong><p>{queue.length?"Waiting to be synchronised.":"No outstanding local changes."}</p></div><div className="panel sync-status-card"><div className="sync-large-icon green"><CheckCircle2 size={24}/></div><span>LAST SYNC</span><strong>{lastSync?lastSync.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):"Not yet"}</strong><p>{lastSync?lastSync.toLocaleDateString():"No sync performed this session."}</p></div></div>
    <section className="panel queue-panel"><div className="panel-heading"><div><h3>Pending update queue</h3><p>Updates are stored in this browser using IndexedDB with localStorage fallback.</p></div><span className="queue-count">{queue.length} queued</span></div>
      {!queue.length?<div className="empty-state"><CheckCircle2 size={30}/><h3>You're all caught up</h3><p>Updates made in Driver Mode or Deliveries will appear here.</p></div>:<div className="queue-list">{queue.map(q=><div className="queue-item" key={q.id}><div className="queue-item-icon"><RefreshCw size={17}/></div><div className="queue-item-info"><strong>{q.deliveryId} updated to {q.status}</strong><span>{q.note||"No additional note"} · {new Date(q.createdAt).toLocaleString()}</span></div><span className="status-badge pending">Queued</span></div>)}</div>}
    </section>
    <div className="sync-explainer"><CircleHelp size={18}/><div><strong>Demo limitation</strong><p>This version demonstrates reliable local persistence and a client-side sync queue. Because it has no central backend, pressing Sync clears the demo queue locally rather than transmitting changes to a server. A production version would authenticate devices and submit queued events to a shared API with server-side conflict resolution.</p></div></div>
  </>;
}

function SimulatorPage({ drivers, deliveries, simDriver, setSimDriver, simulation, setSimulation }) {
  const selected = drivers.find(d=>d.id===simDriver);
  const targets = drivers.filter(d=>d.id!==simDriver).sort((a,b)=>a.active-b.active).slice(0,3);
  const displaced = deliveries.filter(d=>d.driverId===simDriver&&d.status!=="Completed");
  const redistributed = targets.map((driver,i)=>({driver, count:Math.ceil(displaced.length/targets.length)+(i<displaced.length%targets.length?1:0)}));
  return <>
    <PageIntro eyebrow="OPERATIONAL PLANNING" title="What-if simulator" description="Explore how a driver becoming unavailable could affect the delivery network. This simulation does not change live demo records."/>
    <div className="simulator-layout"><section className="panel simulator-input"><div className="panel-heading"><div><h3>Scenario setup</h3><p>Choose a driver to temporarily remove from the network.</p></div><div className="sim-icon"><Activity size={19}/></div></div><label className="field-label">DRIVER UNAVAILABLE</label><select value={simDriver} onChange={e=>{setSimDriver(e.target.value);setSimulation(false);}}>{drivers.map(d=><option key={d.id} value={d.id}>{d.name} · {d.id}</option>)}</select><div className="scenario-driver"><div className="avatar">{selected?.name.slice(0,1)}</div><div><strong>{selected?.name}</strong><span>{selected?.active} active deliveries · {selected?.delayed} delayed</span></div></div><button className="button primary full" onClick={()=>setSimulation(true)}><Zap size={16}/> Run simulation</button></section>
    <section className="panel simulator-results"><div className="panel-heading"><div><h3>Suggested redistribution</h3><p>{simulation?"Illustrative workload rebalancing plan":"Run the scenario to see a suggested plan."}</p></div><span className={`status-badge ${simulation?"completed":"pending"}`}>{simulation?"Simulation ready":"Awaiting input"}</span></div>
      {!simulation?<div className="empty-state"><Activity size={30}/><h3>Ready to simulate</h3><p>Select a driver and run the scenario.</p></div>:<><div className="sim-impact"><div><span>Deliveries affected</span><strong>{displaced.length}</strong></div><div><span>Suggested drivers</span><strong>{targets.length}</strong></div><div><span>Network impact</span><strong className="amber-text">Moderate</strong></div></div><div className="redistribution-list">{redistributed.map(r=><div className="redistribution-row" key={r.driver.id}><div className="avatar small">{r.driver.name.slice(0,1)}</div><div><strong>{r.driver.name}</strong><span>{r.driver.active} currently active</span></div><div className="redistribution-count">+{r.count} deliveries</div></div>)}</div><div className="sim-caveat"><AlertTriangle size={16}/> Illustrative allocation based on current active workload only. A production optimiser would also consider distance, capacity, delivery deadlines and location.</div></>}
    </section></div>
  </>;
}
export default App;