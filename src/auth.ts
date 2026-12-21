import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

/**
 * Auth.js v5 con Google OAuth. Sesión en JWT (cookie cifrada con AUTH_SECRET):
 * no requiere tablas de sesión. Variables: AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  session: { strategy: "jwt" },
  trustHost: true,
  pages: { signIn: "/" },
});

/** Email del usuario logueado (normalizado) o null. */
export async function currentUserEmail(): Promise<string | null> {
  const session = await auth();
  return session?.user?.email?.toLowerCase() ?? null;
}
