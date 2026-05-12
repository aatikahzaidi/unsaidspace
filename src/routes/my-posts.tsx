import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PostCard, type PostRow } from "@/components/PostCard";

export const Route = createFileRoute("/my-posts")({
  head: () => ({ meta: [{ title: "My Posts · Unsaid" }] }),
  component: MyPostsPage,
});

function MyPostsPage() {
  const { user, loading } = useAuth();

  const { data: posts = [], isLoading } = useQuery({
    queryKey: ["my-posts", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("posts").select("*").eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as PostRow[];
    },
  });

  if (loading) return <main className="px-4 py-20 text-center text-muted-foreground">…</main>;

  if (!user) {
    return (
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="font-display text-4xl">Your private corner</h1>
        <p className="text-muted-foreground mt-2">Sign in to see the posts you wrote anonymously.</p>
        <Link to="/auth" className="btn-primary inline-block mt-6">Join</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 pb-24">
      <div className="pt-10 pb-6">
        <h1 className="font-display text-5xl">My Posts</h1>
        <p className="text-muted-foreground mt-1">Only you can see this list.</p>
      </div>
      <div className="space-y-4">
        {isLoading && <p className="text-muted-foreground">Loading…</p>}
        {!isLoading && posts.length === 0 && (
          <div className="card-soft text-center py-12">
            <p className="font-display text-3xl">Nothing yet</p>
            <p className="text-muted-foreground mt-2">Head to the feed and share your first thought.</p>
            <Link to="/posts" className="btn-primary inline-block mt-4">Go share</Link>
          </div>
        )}
        {posts.map((p) => <PostCard key={p.id} post={p} />)}
      </div>
    </main>
  );
}
