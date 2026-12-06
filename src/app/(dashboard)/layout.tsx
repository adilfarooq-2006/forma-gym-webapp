import Link from "next/link";
import DashboardTopbar from "@/components/DashboardTopbar";
import DashboardAuthGate from "@/components/DashboardAuthGate";

const links = [
  ["⌂", "Overview", "/"], ["♙", "Members", "/members"], ["♧", "Staff & trainers", "/staff"],
  ["◷", "Attendance", "/attendance"], ["▦", "Classes", "/classes"], ["◇", "Plans & lockers", "/plans-lockers"],
  ["＄", "Payments", "/payments"], ["⌘", "Lab queries", "/lab-queries"],
];

export default function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <DashboardAuthGate><div className="app-shell">
    <aside className="sidebar">
      <Link href="/" className="brand"><span className="brand-mark">✦</span><span>FORMA<span style={{ color: "#16784c" }}> / </span>GYM</span></Link>
      <div className="nav-label">WORKSPACE</div>
      <nav className="nav-list">{links.map(([icon, label, href]) => <Link className={`nav-item ${href === "/" ? "active" : ""}`} href={href} key={href}><span className="nav-icon">{icon}</span>{label}</Link>)}</nav>
      <div className="side-bottom"><div className="nav-label">PREFERENCES</div><Link className="nav-item" href="/"><span className="nav-icon">⚙</span>Settings</Link><div className="upgrade"><strong>Keep your gym moving</strong><p>Review today’s operations and keep members on track.</p><Link href="/attendance">Open attendance →</Link></div></div>
    </aside>
    <div className="main-shell"><DashboardTopbar />{children}</div>
  </div></DashboardAuthGate>;
}
