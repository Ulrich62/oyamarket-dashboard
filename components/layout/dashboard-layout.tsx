"use client";

import { useState, useCallback, Suspense } from "react";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { MobileNav } from "./mobile-nav";
import { BottomNav } from "./bottom-nav";
import { MediaUploadDrawer } from "@/components/media/media-upload-drawer";
import { PwaNotificationBanner } from "@/components/pwa/pwa-notification-banner";
import { normalizeRole, type SessionUser } from "@/lib/navigation";

type StoreMembership = { storeId: string; role?: string; store: { name: string } };

interface DashboardLayoutProps {
  children: React.ReactNode;
  stores: StoreMembership[];
  currentStoreId: string;
  user: SessionUser;
}

export function DashboardLayout({ children, stores, currentStoreId, user }: DashboardLayoutProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const handleOpenMobileNav = useCallback(() => setMobileNavOpen(true), []);
  const handleCloseMobileNav = useCallback(() => setMobileNavOpen(false), []);

  const role = normalizeRole(stores.find((s) => s.storeId === currentStoreId)?.role);

  return (
    <div className="flex h-dvh overflow-hidden bg-bg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-xl focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-pop"
      >
        Aller au contenu
      </a>

      <Sidebar stores={stores} currentStoreId={currentStoreId} role={role} user={user} />

      <MobileNav
        isOpen={mobileNavOpen}
        onClose={handleCloseMobileNav}
        stores={stores}
        currentStoreId={currentStoreId}
        role={role}
        user={user}
      />

      <div className="relative flex flex-1 flex-col overflow-hidden">
        <Suspense fallback={<div className="h-14 shrink-0 border-b border-line md:h-16" />}>
          <Topbar currentStoreId={currentStoreId} role={role} user={user} onOpenMobileNav={handleOpenMobileNav} />
        </Suspense>

        <main
          id="main-content"
          className="flex-1 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-6 md:px-8 md:pb-10"
        >
          <div className="mx-auto w-full max-w-[1400px]">
            <PwaNotificationBanner storeId={currentStoreId} />
            {children}
          </div>
        </main>
      </div>

      <BottomNav role={role} onOpenMenu={handleOpenMobileNav} />
      <MediaUploadDrawer />
    </div>
  );
}
