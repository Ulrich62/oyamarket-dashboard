import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  ChartColumn,
  Images,
  Users,
  Settings,
  type LucideIcon,
} from "lucide-react";

export type MemberRole = "ADMIN" | "STAFF" | "DELIVERY";

export interface NavItem {
  name: string;
  /** Libellé court pour la barre mobile. */
  short?: string;
  href: string;
  icon: LucideIcon;
  roles: MemberRole[];
  section: "store" | "org";
}

/** Source unique de la navigation (sidebar, tiroir mobile, barre du bas). */
export const NAV_ITEMS: NavItem[] = [
  { name: "Accueil", href: "/", icon: LayoutDashboard, roles: ["ADMIN", "STAFF"], section: "store" },
  { name: "Commandes", href: "/orders", icon: ShoppingCart, roles: ["ADMIN", "STAFF", "DELIVERY"], section: "store" },
  { name: "Catalogue", href: "/products", icon: Package, roles: ["ADMIN", "STAFF"], section: "store" },
  { name: "Analytics", href: "/analytics", icon: ChartColumn, roles: ["ADMIN", "STAFF"], section: "store" },
  { name: "Médiathèque", short: "Médias", href: "/media", icon: Images, roles: ["ADMIN", "STAFF"], section: "store" },
  { name: "Équipe", href: "/team", icon: Users, roles: ["ADMIN"], section: "org" },
  { name: "Paramètres", href: "/settings", icon: Settings, roles: ["ADMIN"], section: "org" },
];

export function normalizeRole(role: string | undefined | null): MemberRole {
  return role === "ADMIN" || role === "DELIVERY" ? role : "STAFF";
}

export function navFor(role: MemberRole) {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}

export function isActivePath(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export const ROLE_LABEL: Record<MemberRole, string> = {
  ADMIN: "Administrateur",
  STAFF: "Équipe",
  DELIVERY: "Livreur",
};

export interface SessionUser {
  name: string | null;
  email: string | null;
}

export function initials(user: SessionUser) {
  const source = (user.name || user.email || "?").trim();
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] || "?") + (parts[1]?.[0] || "")).toUpperCase();
}
