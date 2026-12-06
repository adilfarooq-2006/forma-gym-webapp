"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  ["⌂", "Overview", "/"],
  ["♙", "Members", "/members"],
  ["♧", "Staff & trainers", "/staff"],
  ["◷", "Attendance", "/attendance"],
  ["▦", "Classes", "/classes"],
  ["◇", "Plans & lockers", "/plans-lockers"],
  ["＄", "Payments", "/payments"],
  ["⌘", "Lab queries", "/lab-queries"],
] as const;

export default function SidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="nav-list">
      {links.map(([icon, label, href]) => {
        const active =
          href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            className={`nav-item ${active ? "active" : ""}`}
            href={href}
            key={href}
          >
            <span className="nav-icon">{icon}</span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
