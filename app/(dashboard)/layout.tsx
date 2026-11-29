import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { getUserStores, requireStoreId } from "@/lib/actions/store-context";
import { auth } from "@/auth";

export default async function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [stores, session] = await Promise.all([getUserStores(), auth()]);
  let currentStoreId = "";
  try {
    currentStoreId = await requireStoreId();
  } catch {
    // Aucune boutique
  }

  const user = { name: session?.user?.name ?? null, email: session?.user?.email ?? null };

  return (
    <DashboardLayout stores={stores} currentStoreId={currentStoreId} user={user}>
      {children}
    </DashboardLayout>
  );
}
