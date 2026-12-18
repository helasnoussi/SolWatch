import Link from "next/link";
import { headers } from "next/headers";
import { Logo } from "@/components/logo";
import { dashboardText } from "@/lib/i18n/dashboard";
import { pageLanguage } from "@/lib/languages";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error, lang } = await searchParams;
  const h = await headers();
  const language = pageLanguage({ query: lang, cookies: h.get("cookie"), acceptLanguage: h.get("accept-language") });
  const t = dashboardText(language);
  return (
    <main lang={language} className="flex flex-1 items-center justify-center px-5">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-8">
        <Link href="/">
          <Logo />
        </Link>
        <h1 className="mt-8 text-xl font-semibold">{t.loginTitle}</h1>
        <p className="mt-1 text-sm text-muted">{t.loginIntro}</p>
        {error && <p className="mt-4 text-sm text-red-400">{t.loginLinkError}</p>}
        <LoginForm
          t={{
            guest: t.loginGuest,
            opening: t.loginOpening,
            or: t.loginOr,
            emailPlaceholder: t.loginEmailPlaceholder,
            send: t.loginSend,
            sending: t.loginSending,
            sent: t.loginSent,
          }}
        />
        <p className="mt-6 text-xs text-muted">
          {t.loginEmailOnly}{" "}
          <Link href="/privacy" className="underline hover:text-foreground">
            {t.privacyTitle}
          </Link>
        </p>
      </div>
    </main>
  );
}
