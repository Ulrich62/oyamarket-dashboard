"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, PanelLeftClose, PanelLeftOpen, Store as StoreIcon } from "lucide-react";
import { signOut } from "next-auth/react";
import { cn } from "@/lib/utils";
import { navFor, isActivePath, initials, ROLE_LABEL, type MemberRole, type SessionUser, type NavItem } from "@/lib/navigation";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { StoreSwitcher } from "./store-switcher";

type StoreMembership = { storeId: string; store: { name: string } };

const COLLAPSE_KEY = "om-sidebar-collapsed";

export function Sidebar({
  stores,
  currentStoreId,
  role,
  user,
}: {
  stores: StoreMembership[];
  currentStoreId: string;
  role: MemberRole;
  user: SessionUser;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  // Repli automatique sur tablette, choix mémorisé sur grand écran.
  useEffect(() => {
    const apply = () => {
      if (window.innerWidth < 1024) setCollapsed(true);
      else {
        try {
          setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
        } catch {
          setCollapsed(false);
        }
      }
    };
    apply();
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, []);

  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !c;
    });
  };

  const items = navFor(role);
  const storeItems = items.filter((i) => i.section === "store");
  const orgItems = items.filter((i) => i.section === "org");
  const currentStore = stores.find((s) => s.storeId === currentStoreId)?.store;

  const renderLink = (link: NavItem) => {
    const active = isActivePath(pathname, link.href);
    const Icon = link.icon;
    return (
      <li key={link.href}>
        <Link
          href={link.href}
          title={collapsed ? link.name : undefined}
          aria-current={active ? "page" : undefined}
          className={cn(
            "group relative flex h-10 items-center rounded-xl text-[14px] font-medium",
            collapsed ? "justify-center" : "gap-3 px-3",
            active ? "bg-accent/10 text-ink font-semibold" : "text-ink-3 hover:bg-bg-elev-2 hover:text-ink"
          )}
        >
          {active && !collapsed && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-accent" aria-hidden="true" />}
          <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-accent" : "text-ink-4 group-hover:text-ink-2")} />
          {!collapsed && <span className="truncate">{link.name}</span>}
          {collapsed && <span className="sr-only">{link.name}</span>}
        </Link>
      </li>
    );
  };

  return (
    <aside
      className={cn(
        "hidden md:flex shrink-0 flex-col border-r border-line bg-bg-elev transition-[width] duration-200 ease-out",
        collapsed ? "w-[72px]" : "w-[248px]"
      )}
      aria-label="Navigation principale"
    >
      <div className="flex h-16 items-center border-b border-line-soft px-3">
        {collapsed ? (
          <button
            type="button"
            onClick={toggle}
            title={currentStore?.name || "Boutique"}
            aria-label="Déplier le menu"
            className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent hover:bg-accent/15"
          >
            <StoreIcon className="h-5 w-5" />
          </button>
        ) : (
          <StoreSwitcher stores={stores} currentStoreId={currentStoreId} />
        )}
      </div>

      <nav className="flex flex-1 flex-col gap-6 overflow-y-auto p-3">
        <div>
          {!collapsed && <p className="mb-1.5 px-3 text-xs font-medium text-ink-4">Boutique</p>}
          <ul className="flex flex-col gap-0.5">{storeItems.map(renderLink)}</ul>
        </div>
        {orgItems.length > 0 && (
          <div>
            {!collapsed && <p className="mb-1.5 px-3 text-xs font-medium text-ink-4">Organisation</p>}
            <ul className="flex flex-col gap-0.5">{orgItems.map(renderLink)}</ul>
          </div>
        )}
      </nav>

      <div className="flex flex-col gap-1 border-t border-line-soft p-3">
        {!collapsed && (
          <div className="mb-1 flex items-center gap-3 rounded-xl px-2 py-1.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-[13px] font-bold text-accent">
              {initials(user)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-ink">{user.name || user.email || "Mon compte"}</p>
              <p className="truncate text-xs text-ink-4">{ROLE_LABEL[role]}</p>
            </div>
          </div>
        )}
        <ThemeToggle withLabel={!collapsed} className={collapsed ? "mx-auto" : undefined} />
        <button
          type="button"
          onClick={toggle}
          title={collapsed ? "Déplier le menu" : "Replier le menu"}
          className={cn(
            "flex h-10 items-center rounded-xl text-[13px] font-medium text-ink-3 hover:bg-bg-elev-2 hover:text-ink",
            collapsed ? "mx-auto w-10 justify-center" : "gap-2.5 px-3"
          )}
        >
          {collapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <PanelLeftClose className="h-[18px] w-[18px]" />}
          {collapsed ? <span className="sr-only">Déplier le menu</span> : <span>Replier le menu</span>}
        </button>
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
          title="Déconnexion"
          className={cn(
            "flex h-10 items-center rounded-xl text-[13px] font-medium text-ink-3 hover:bg-red-500/10 hover:text-red-400",
            collapsed ? "mx-auto w-10 justify-center" : "gap-2.5 px-3"
          )}
        >
          <LogOut className="h-[18px] w-[18px]" />
          {collapsed ? <span className="sr-only">Déconnexion</span> : <span>Déconnexion</span>}
        </button>
      </div>
    </aside>
  );
}
