"use client";

import { Search, UploadCloud, Menu } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useMediaUploader } from "@/lib/store/use-media-uploader";
import { NotificationCenter } from "@/components/notifications/notification-center";
import { PwaInstallButton } from "@/components/pwa/pwa-install-button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { initials, type MemberRole, type SessionUser } from "@/lib/navigation";

interface TopbarProps {
  currentStoreId?: string;
  role: MemberRole;
  user: SessionUser;
  onOpenMobileNav?: () => void;
}

/**
 * Barre du haut. La recherche est désormais réelle : elle ouvre la liste des commandes
 * filtrée par nom, téléphone ou numéro de commande (raccourci ⌘K / Ctrl+K ou « / »).
 */
export function Topbar({ currentStoreId, role, user, onOpenMobileNav }: TopbarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { openUploader } = useMediaUploader();
  const inputRef = useRef<HTMLInputElement>(null);
  const urlQuery = pathname === "/orders" ? searchParams.get("q") ?? "" : "";
  const [draft, setDraft] = useState<string | null>(null);
  const query = draft ?? urlQuery;
  const [isMac, setIsMac] = useState(true);

  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform));
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    setDraft(null);
    router.push(q ? `/orders?status=ALL&q=${encodeURIComponent(q)}` : "/orders");
    inputRef.current?.blur();
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 md:h-16 shrink-0 items-center gap-2 border-b border-line bg-bg/85 px-3 backdrop-blur-md sm:px-6">
      <button
        type="button"
        onClick={onOpenMobileNav}
        className="-ml-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-2 hover:bg-bg-elev-2 md:hidden"
        aria-label="Ouvrir le menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      <form role="search" onSubmit={submit} className="relative min-w-0 flex-1 md:max-w-[440px]">
        <label htmlFor="global-search" className="sr-only">
          Rechercher une commande
        </label>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-4" aria-hidden="true" />
        <input
          ref={inputRef}
          id="global-search"
          type="search"
          value={query}
          onChange={(e) => setDraft(e.target.value)}
          enterKeyHint="search"
          placeholder={role === "DELIVERY" ? "Client, téléphone…" : "Commande, client, téléphone…"}
          className="h-10 w-full rounded-xl border border-line bg-bg-elev pl-9 pr-3 text-[14px] text-ink placeholder:text-ink-4 focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15 sm:pr-14"
        />
        <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-line px-1.5 py-0.5 font-mono text-[11px] text-ink-4 sm:block">
          {isMac ? "⌘K" : "Ctrl K"}
        </kbd>
      </form>

      <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
        <PwaInstallButton />
        {role !== "DELIVERY" && (
          <button
            type="button"
            onClick={() => openUploader()}
            title="Téléverser un média"
            aria-label="Téléverser un média"
            className="hidden h-10 w-10 items-center justify-center rounded-xl text-ink-3 hover:bg-bg-elev-2 hover:text-ink sm:inline-flex"
          >
            <UploadCloud className="h-5 w-5" />
          </button>
        )}
        <ThemeToggle className="md:hidden" />
        <NotificationCenter storeId={currentStoreId} />
        <span
          className="ml-1 hidden h-9 w-9 select-none items-center justify-center rounded-full bg-accent/15 text-[13px] font-bold text-accent sm:flex"
          title={user.name || user.email || undefined}
          aria-hidden="true"
        >
          {initials(user)}
        </span>
      </div>
    </header>
  );
}
