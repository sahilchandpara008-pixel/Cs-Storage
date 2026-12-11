"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { NavGroup } from "@/components/nav";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

// Phones only (hidden from md up, where the sidebar shows): a Menu button in
// the top bar that opens the full page list, with the same "waiting" badges.
export function MobileMenu({
  groups,
  email,
  isOwner,
  signOut,
}: {
  groups: NavGroup[];
  email: string;
  isOwner: boolean;
  signOut: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const items = groups.flatMap((g) => g.items);
  const current = items.find((i) => isActive(pathname, i.href));
  const waiting = items.reduce((n, i) => n + (i.badge ?? 0), 0);

  // Close with the Back/Escape key and stop the page scrolling behind it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="mobile-menu"
        className="relative inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/15 px-3 text-sm font-medium text-[#e4e4e7]"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
        {current?.label ?? "Menu"}
        {waiting > 0 && (
          <span className="rounded-full bg-brand-500 px-2 py-0.5 text-xs font-bold text-ink-900">
            {waiting}
            <span className="sr-only"> waiting</span>
          </span>
        )}
      </button>

      {open && (
        <div id="mobile-menu" role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-0 z-50">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="absolute inset-0 h-full w-full bg-black/60"
          />
          <div className="absolute inset-y-0 right-0 flex w-[86%] max-w-xs flex-col border-l border-[#1f1f25] bg-[#0f0f12]">
            <div className="flex items-center justify-between border-b border-[#1f1f25] px-4 py-3">
              <span className="font-display text-lg font-semibold text-white">Menu</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="grid h-10 w-10 place-items-center rounded-lg text-xl text-[#c4c4cc] hover:bg-white/5"
              >
                ✕
              </button>
            </div>
            <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-3">
              {groups.map((g) => (
                <div key={g.label} className="mb-3">
                  <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[.18em] text-gray-500">{g.label}</p>
                  {g.items.map((item) => {
                    const active = isActive(pathname, item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-medium ${
                          active ? "bg-brand-500/15 font-semibold text-brand-400" : "text-[#c4c4cc] hover:bg-white/5"
                        }`}
                      >
                        {item.label}
                        {!!item.badge && (
                          <span className="ml-auto rounded-full bg-brand-500 px-2 py-0.5 text-xs font-bold text-ink-900">
                            {item.badge}
                            <span className="sr-only"> waiting</span>
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              ))}
            </nav>
            <div className="flex items-center gap-3 border-t border-[#1f1f25] px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-[#e4e4e7]">{email}</p>
                <p className="text-[11px] text-gray-500">{isOwner ? "Owner" : "Content admin"}</p>
              </div>
              <form action={signOut}>
                <button className="min-h-10 rounded-lg border border-white/15 px-3 text-sm font-medium text-[#e4e4e7]">
                  Sign out
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
