"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { navFor, isActivePath, type MemberRole } from "@/lib/navigation";

/**
 * Barre de navigation mobile : 4 destinations maximum + « Menu ».
 * Filtrée par rôle (un livreur ne voit que ses livraisons).
 */
export function BottomNav({ role, onOpenMenu }: { role: MemberRole; onOpenMenu: () => void }) {
  const pathname = usePathname();
  const items = navFor(role).filter((i) => i.section === "store").slice(0, 4);

  const itemClass = (active: boolean) =>
    cn(
      "flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-medium active:scale-95",
      active ? "text-accent" : "text-ink-3"
    );

  return (
    <nav
      aria-label="Navigation mobile"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <ul className="mx-auto flex max-w-md items-center gap-1">
        {items.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          const label = role === "DELIVERY" && item.href === "/orders" ? "Livraisons" : item.short || item.name;
          return (
            <li key={item.href} className="flex flex-1">
              <Link href={item.href} aria-current={active ? "page" : undefined} className={itemClass(active)}>
                <span
                  className={cn(
                    "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                    active && "bg-accent/12"
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className={cn("max-w-full truncate", active && "font-semibold")}>{label}</span>
              </Link>
            </li>
          );
        })}
        <li className="flex flex-1">
          <button type="button" onClick={onOpenMenu} aria-label="Ouvrir le menu complet" className={itemClass(false)}>
            <span className="flex h-7 w-12 items-center justify-center rounded-full">
              <Menu className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>Menu</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
