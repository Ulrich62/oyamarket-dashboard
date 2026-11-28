"use server";

import { cookies } from "next/headers";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { Role } from "@prisma/client";

export async function requireStoreId(): Promise<string> {
  const session = await auth();
  if (!session?.user) throw new Error("Non autorisé");
  const user = session.user;

  const cookieStore = await cookies();
  const storeIdCookie = cookieStore.get("store_id")?.value;

  if (storeIdCookie) {
    const member = await prisma.storeMember.findUnique({
      where: { userId_storeId: { userId: user.id!, storeId: storeIdCookie! } },
      select: { storeId: true },
    });
    if (member) return member.storeId;
  }

  const member = await prisma.storeMember.findFirst({
    where: { userId: user.id! },
    select: { storeId: true },
  });
  
  if (!member) throw new Error("Aucune boutique trouvée");
  return member.storeId;
}

// Never load the password hash; never load store secrets (capiToken) into the member context.
const MEMBER_INCLUDE = {
  user: { select: { id: true, name: true, email: true, phone: true, image: true } },
  store: { select: { id: true, name: true, currency: true, supportEmail: true } },
} as const;

export async function getCurrentMemberContext() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Non autorisé");
  const userId = session.user.id;

  const cookieStore = await cookies();
  const storeIdCookie = cookieStore.get("store_id")?.value;

  const memberFromCookie = storeIdCookie
    ? await prisma.storeMember.findUnique({
        where: { userId_storeId: { userId, storeId: storeIdCookie } },
        include: MEMBER_INCLUDE,
      })
    : null;

  const finalMember =
    memberFromCookie ||
    (await prisma.storeMember.findFirst({
      where: { userId },
      include: MEMBER_INCLUDE,
    }));

  if (!finalMember) throw new Error("Aucune boutique trouvée");

  return {
    userId,
    storeId: finalMember.storeId,
    role: finalMember.role,
    memberId: finalMember.id,
    user: finalMember.user,
    store: finalMember.store,
  };
}

export async function requireAdminStoreId(): Promise<{
  storeId: string;
  role: Role;
  userId: string;
  memberId: string;
}> {
  const context = await getCurrentMemberContext();
  if (context.role !== "ADMIN") {
    throw new Error("Accès réservé aux administrateurs");
  }

  return {
    storeId: context.storeId,
    role: context.role,
    userId: context.userId,
    memberId: context.memberId,
  };
}

/** Throws unless the current member has one of the allowed roles. */
export async function requireRole(allowed: Role[]) {
  const context = await getCurrentMemberContext();
  if (!allowed.includes(context.role)) {
    throw new Error("Action non autorisée pour votre rôle");
  }
  return context;
}

export async function switchStore(storeId: string) {
  const cookieStore = await cookies();
  cookieStore.set("store_id", storeId, {
    path: "/",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 90,
  });
}

export async function getUserStores() {
  const session = await auth();
  if (!session?.user) return [];
  
  return prisma.storeMember.findMany({
    where: { userId: session.user.id! },
    include: { store: { select: { id: true, name: true } } },
  });
}
