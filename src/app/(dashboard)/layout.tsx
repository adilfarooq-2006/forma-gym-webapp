import Link from "next/link";
import DashboardTopbar from "@/components/DashboardTopbar";
import DashboardAuthGate from "@/components/DashboardAuthGate";
import SidebarNav from "@/components/SidebarNav";

export default function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <DashboardAuthGate>
      <div className="app-shell">
        <aside className="sidebar">
          <Link href="/" className="brand">
            <span className="brand-mark">✦</span>
            <span>FORMA</span>
          </Link>
          <div className="nav-label">WORKSPACE</div>
          <SidebarNav />
          <div className="side-bottom">
            <div className="nav-label">DATABASE LAB</div>
            <Link className="nav-item" href="/lab-queries">
              <span className="nav-icon">⌘</span>Lab Query Console
            </Link>
            <div className="upgrade">
              <strong>Keep your gym moving</strong>
              <p>Review today’s operations and keep members on track.</p>
              <Link href="/attendance">Open attendance →</Link>
            </div>
          </div>
        </aside>
        <div className="main-shell">
          <DashboardTopbar />
          {children}
        </div>
      </div>
    </DashboardAuthGate>
  );
}
