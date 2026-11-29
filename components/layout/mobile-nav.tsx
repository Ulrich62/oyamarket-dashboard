"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, X } from "lucide-react";
import { signOut } from "next-auth/react";
import { cn } from "@/lib/utils";
import { navFor, isActivePath, initials, ROLE_LABEL, type MemberRole, type SessionUser, type NavItem } from "@/lib/navigation";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { StoreSwitcher } from "./store-switcher";

type StoreMembership = { storeId: string; store: { name: string } };

interface MobileNavProps {
  isOpen: boolean;
  onClose: () => void;
  stores: StoreMembership[];
  currentStoreId: string;
  role: MemberRole;
  user: SessionUser;
}

const noopSubscribe = () => () => {};

export function MobileNav({ isOpen, onClose, stores, currentStoreId, role, user }: MobileNavProps) {
  const pathname = usePathname();
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const prevPathname = useRef(pathname);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [isOpen, onClose]);

  // Ferme le tiroir quand la page change.
  useEffect(() => {
    if (prevPathname.current !== pathname) {
      prevPathname.current = pathname;
      onClose();
    }
  }, [pathname, onClose]);

  if (!mounted || !isOpen) return null;

  const items = navFor(role);
  const storeItems = items.filter((i) => i.section === "store");
  const orgItems = items.filter((i) => i.section === "org");

  const renderLink = (link: NavItem) => {
    const active = isActivePath(pathname, link.href);
    const Icon = link.icon;
    return (
      <li key={link.href}>
        <Link
          href={link.href}
          onClick={onClose}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex h-12 items-center gap-3 rounded-xl px-3 text-[15px] font-medium",
            active ? "bg-accent/10 font-semibold text-accent" : "text-ink-2 active:bg-bg-elev-2"
          )}
        >
          <Icon className={cn("h-5 w-5 shrink-0", active ? "text-accent" : "text-ink-4")} />
          {role === "DELIVERY" && link.href === "/orders" ? "Mes livraisons" : link.name}
        </Link>
      </li>
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex md:hidden">
      <div className="fixed inset-0 bg-[var(--om-overlay)]" onClick={onClose} aria-hidden="true" />

      <aside
        className="relative z-10 flex h-full w-[300px] max-w-[86vw] flex-col overflow-y-auto border-r border-line bg-surface text-ink shadow-pop animate-in slide-in-from-left duration-200"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
      >
        <div className="flex items-center gap-2 border-b border-line p-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
          <div className="min-w-0 flex-1">
            <StoreSwitcher stores={stores} currentStoreId={currentStoreId} />
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-3 hover:bg-bg-elev-2 hover:text-ink"
            aria-label="Fermer le menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-5 p-3" aria-label="Navigation">
          <div>
            <p className="mb-1.5 px-3 text-xs font-medium text-ink-4">Boutique</p>
            <ul className="flex flex-col gap-0.5">{storeItems.map(renderLink)}</ul>
          </div>
          {orgItems.length > 0 && (
            <div>
              <p className="mb-1.5 px-3 text-xs font-medium text-ink-4">Organisation</p>
              <ul className="flex flex-col gap-0.5">{orgItems.map(renderLink)}</ul>
            </div>
          )}
        </nav>

        <div className="flex flex-col gap-2 border-t border-line p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-3 px-2 py-1">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-sm font-bold text-accent">
              {initials(user)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{user.name || "Mon compte"}</p>
              <p className="truncate text-xs text-ink-4">
                {ROLE_LABEL[role]}
                {user.email ? ` · ${user.email}` : ""}
              </p>
            </div>
          </div>
          <ThemeToggle withLabel />
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 text-sm font-semibold text-red-400 hover:bg-red-500/15"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            Déconnexion
          </button>
        </div>
      </aside>
    </div>,
    document.body
  );
}
