import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import { prisma } from "@/lib/prisma"
import bcrypt from "bcryptjs"
import { z } from "zod"

// bcrypt hash of a random string, used to equalize timing for unknown emails
const DUMMY_HASH = "$2b$10$CwTycUXWue0Thq9StjUM0uJ8.QwYk0q1Y0pQ3m7kZ8bXk1x8T8N5e"

export const { handlers, signIn, signOut, auth } = NextAuth({
  trustHost: true,
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Mot de passe", type: "password" }
      },
      async authorize(credentials) {
        const parsedCredentials = z
          .object({ email: z.string().trim().email().max(200), password: z.string().min(6).max(200) })
          .safeParse(credentials)
        if (!parsedCredentials.success) return null

        const { email, password } = parsedCredentials.data
        const user = await prisma.user.findFirst({
          where: { email: { equals: email, mode: "insensitive" } },
        })

        // Always run bcrypt so response time does not reveal whether the account exists
        const passwordsMatch = await bcrypt.compare(password, user?.password || DUMMY_HASH)
        if (!user || !user.password || !passwordsMatch) return null

        return { id: user.id, email: user.email, name: user.name }
      }
    })
  ],
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60,
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id
      }
      return token
    },
    async session({ session, token }) {
      if (token.id && session.user) {
        session.user.id = token.id as string
      }
      return session
    }
  }
})
