import Link from "next/link";
import { Logo } from "@/components/logo";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  return (
    <main className="flex flex-1 items-center justify-center px-5">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-8">
        <Link href="/">
          <Logo />
        </Link>
        <h1 className="mt-8 text-xl font-semibold">Sign in</h1>
        <p className="mt-1 text-sm text-muted">Jump in as a guest, or get a magic link by email.</p>
        {error && <p className="mt-4 text-sm text-red-400">That link expired or was already used. Ask for a new one, or try as a guest.</p>}
        <LoginForm />
        <p className="mt-6 text-xs text-muted">
          We only use your email to sign you in.{" "}
          <Link href="/privacy" className="underline hover:text-foreground">
            Privacy
          </Link>
        </p>
      </div>
    </main>
  );
}
