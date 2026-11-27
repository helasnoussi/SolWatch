import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

/** Fictional protocol blog used to demo the agent end to end. */
export default async function DemoBlog() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
  const { data: posts } = await supabase
    .from("demo_posts")
    .select("id, title, body, created_at")
    .order("created_at", { ascending: false });

  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-12">
      <p className="text-xs uppercase tracking-widest text-muted">Demo · fictional protocol, not a real project</p>
      <h1 className="mt-2 text-3xl font-semibold">Quillfern Finance announcements</h1>
      <div className="mt-10 space-y-10">
        {(posts ?? []).map((p) => (
          <article key={p.id}>
            <time className="text-xs text-muted">{new Date(p.created_at).toUTCString()}</time>
            <h2 className="mt-1 text-xl font-semibold">{p.title}</h2>
            <p className="mt-2 leading-relaxed text-muted">{p.body}</p>
          </article>
        ))}
      </div>
    </main>
  );
}
