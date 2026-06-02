import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isMean } from "@/lib/kindness";

const SYSTEM = `You are a content moderator for "Unsaid", a safe anonymous community for sharing thoughts, struggles, art and reflection.
Decide if the user's text contains any of: hate speech, slurs, harassment of an individual, sexual content involving minors, explicit sexual content, threats of violence, or doxxing.
Venting, sadness, swearing, mentions of self-harm in a personal way, dark humour, or strong opinions are NOT flagged.
Respond with ONLY a JSON object: {"flagged": boolean, "reason": string}.
"reason" is a short 2-4 word category (e.g. "hate speech", "harassment", "threats"). If not flagged, reason is "".`;

async function aiModerate(text: string, kind: "post" | "comment"): Promise<{ flagged: boolean; reason?: string }> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) return { flagged: false };
  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: `Kind: ${kind}\n\n${text}` },
        ],
        response_format: { type: "json_object" },
      }),
    });
    if (!res.ok) return { flagged: false };
    const json: any = await res.json();
    const parsed = JSON.parse(json?.choices?.[0]?.message?.content ?? "{}");
    if (parsed?.flagged === true) return { flagged: true, reason: String(parsed.reason || "policy violation") };
    return { flagged: false };
  } catch {
    return { flagged: false };
  }
}

const PostInput = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().max(20000).default(""),
  category: z.string().min(1).max(64),
  image_url: z.string().url().max(2048).nullable().optional(),
  override: z.boolean().optional(),
});

export const createPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => PostInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const combined = `${data.title}\n\n${data.content}`;
    if (!data.override) {
      if (isMean(combined)) {
        return { ok: false as const, flagged: true, reason: "harsh language" };
      }
      const r = await aiModerate(combined, "post");
      if (r.flagged) return { ok: false as const, flagged: true, reason: r.reason ?? "policy violation" };
    }
    const { data: row, error } = await supabase.rpc("create_post", {
      _title: data.title,
      _content: data.content,
      _category: data.category,
      _image_url: (data.image_url ?? null) as any,
      _override: !!data.override,
      _override_reason: (data.override ? "user override after warning" : null) as any,
    });
    if (error) throw new Error(error.message);
    return { ok: true as const, id: row as unknown as string };
  });

const EditPostInput = z.object({
  post_id: z.string().uuid(),
  title: z.string().trim().min(1).max(200),
  content: z.string().max(20000).default(""),
  category: z.string().min(1).max(64).optional(),
  override: z.boolean().optional(),
});

export const editPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => EditPostInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const combined = `${data.title}\n\n${data.content}`;
    if (!data.override) {
      if (isMean(combined)) return { ok: false as const, flagged: true, reason: "harsh language" };
      const r = await aiModerate(combined, "post");
      if (r.flagged) return { ok: false as const, flagged: true, reason: r.reason ?? "policy violation" };
    }
    const { error } = await supabase.rpc("edit_post", {
      _post_id: data.post_id,
      _title: data.title,
      _content: data.content,
      _override: !!data.override,
      _override_reason: (data.override ? "user override after warning" : null) as any,
      _category: (data.category ?? null) as any,
    });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

const EditCommentInput = z.object({
  comment_id: z.string().uuid(),
  content: z.string().trim().min(1).max(5000),
  override: z.boolean().optional(),
});

export const editComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => EditCommentInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    if (!data.override) {
      if (isMean(data.content)) return { ok: false as const, flagged: true, reason: "harsh language" };
      const r = await aiModerate(data.content, "comment");
      if (r.flagged) return { ok: false as const, flagged: true, reason: r.reason ?? "policy violation" };
    }
    const { error } = await supabase.rpc("edit_comment", {
      _comment_id: data.comment_id,
      _content: data.content,
      _override: !!data.override,
      _override_reason: (data.override ? "user override after warning" : null) as any,
    });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

const CommentInput = z.object({
  post_id: z.string().uuid(),
  content: z.string().trim().min(1).max(5000),
  parent_comment_id: z.string().uuid().nullable().optional(),
  override: z.boolean().optional(),
});

export const createComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => CommentInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    if (!data.override) {
      if (isMean(data.content)) {
        return { ok: false as const, flagged: true, reason: "harsh language" };
      }
      const r = await aiModerate(data.content, "comment");
      if (r.flagged) return { ok: false as const, flagged: true, reason: r.reason ?? "policy violation" };
    }
    const { data: row, error } = await supabase.rpc("create_comment", {
      _post_id: data.post_id,
      _content: data.content,
      _override: !!data.override,
      _override_reason: (data.override ? "user override after warning" : null) as any,
      _parent_comment_id: (data.parent_comment_id ?? null) as any,
    });
    if (error) throw new Error(error.message);
    return { ok: true as const, id: row as unknown as string };
  });
