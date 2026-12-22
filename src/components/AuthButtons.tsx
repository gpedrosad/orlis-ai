import { signIn, signOut } from "@/auth";
import { GoogleIcon, LogOutIcon } from "./Icons";

export function SignInButton() {
  return (
    <form
      action={async () => {
        "use server";
        await signIn("google", { redirectTo: "/chat" });
      }}
    >
      <button type="submit" className="btn-google">
        <GoogleIcon size={18} />
        Ingresar con Google
      </button>
    </form>
  );
}

export function SignOutButton() {
  return (
    <form
      action={async () => {
        "use server";
        await signOut({ redirectTo: "/" });
      }}
    >
      <button type="submit" className="secondary btn-sm">
        <LogOutIcon size={14} />
        Salir
      </button>
    </form>
  );
}
