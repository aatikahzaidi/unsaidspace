# Unsaid — big rework

I'll group the work so you can see what's coming. Everything below is one continuous push; just confirm and I'll build it.

## 1. Auth — Google only

- Switch to **Continue with Google** (OAuth) on the auth page.
- Remove email/password signup and signin form entirely.
- Each account is uniquely tied to a Google account; no passwords.
- Add a line under the Google button: *"We never send notifications or emails to your address — it's only used to sign you back in."*
- The admin (`aatikahzaidi@gmail.com`) auto-gets the admin role on first Google sign-in (the existing trigger handles this).
- Existing email/password accounts will no longer be able to sign in. If you want, I can keep email sign-in available as a hidden fallback for you only — say the word.

## 2. Header / mobile responsiveness

- Replace the round "U" logo with a new minimal speech-bubble + scribble icon (generated, light bg, dark icon).
- Remove "Home" from the nav entirely (the logo is the home link).
- **Desktop signed-in nav:** Posts · Suggestions · Me · Alerts · Admin (if admin) · Sign out
- **Mobile signed-in nav:** logo · Posts (icon + label) · hamburger
  - Hamburger contains: Suggestions, Me, Alerts, Admin (if admin), Sign out
- **Signed-out:** "Join" stays as a visible button on both desktop and mobile, never hidden in the menu.
- Fix all overflow / horizontal scroll issues; make everything fit ≤375px viewports.
- Same font on desktop and mobile (no device-conditional font swaps).
- Alerts icon gets a small red badge with the unread count; hidden when 0; works on desktop button and inside the mobile hamburger.

## 3. Homepage

- Remove the icon next to "a safe corner of the internet" and remove the pink hover border (no hover effect).
- "Share something" button → goes to `/posts` AND auto-opens the Share modal.
- "Read what others said" → goes to `/posts` only (no modal).

## 4. The Archive (posts page)

- **Sort control** top-right: "Newest" / "Most liked". Pinned posts always stay on top regardless of sort.
- **Search bar** (only visible if admin enabled it in admin panel) — filters by keyword in title or content; "No matching posts found" empty state.
- When viewing a category and clicking "Write a post", the Share modal opens with that category preselected (still changeable).
- Empty-state "Be the first to share…" only shows when the category genuinely has zero posts.
- Each post card gets a small **pencil (edit)** icon to the left of the trash icon — owner only.
- Art & Media images render at natural size (no forced stretch / blur) up to a max width.

## 5. Editing posts & comments (users only, not admin)

- Edit lets you change title, content, and category.
- Switching out of Art & Media clears the attached image.
- Cancel button reverts.
- If edited **>2 hours** after creation, post shows a small "edited" tag next to the category. Within 2 hours, no tag. Same rule for comments.
- Admin can only delete, never edit.

## 6. Delete confirmation modal

- Dim the red Delete button slightly (less neon).
- Remove the ✦ star at the top.
- **When admin deletes someone else's post or comment**, modal asks for a required reason. That reason becomes a notification to the original author ("Your post was removed by admin: <reason>").

## 7. Notifications

- Remove the ✦ star next to "All Clear" empty state.
- **Grouped likes:** instead of N rows for N likes on the same post/comment, show one row "X people liked your post" / "X people liked your comment". When a new like comes in it bumps to top with the new count. Click → goes to the post.
- New notification types: post pinned by admin, post/comment removed by admin (with reason), suggestion received (admin only), AI-flagged post/comment for review (admin only).
- Red unread badge on the bell.

## 8. "Me" page

- Now shows **two tabs**: "My posts" and "My comments" (comments link back to their parent post).
- Top-right: small **Delete account** link → confirmation modal. On confirm: deletes all the user's likes, comments, posts, then deletes the auth user, then signs out.

## 9. Suggestions feature

- New `/suggestions` route. Explainer copy + "Write Suggestion" button → modal with a textarea.
- Submitting creates a `suggestions` row and a notification to the admin.
- Admin sees suggestions in the admin panel (new section).

## 10. Admin panel

- Remove the "Moderation" section (you pin/delete from The Archive directly).
- Stats: total posts, total likes, total users, **plus per-category post counts**.
- Categories: add / **edit (label, emoji, color, sort order)** / delete.
- Toggle: "Enable search bar in The Archive".
- New section: Suggestions inbox.
- New section: Flagged for review (posts & comments users pushed past a moderation warning).
- Remove Weekly Prompts entirely (table + UI).
- Notify the post owner when admin pins their post.

## 11. Moderation (3 layers, all using Lovable AI Gateway — `google/gemini-2.5-flash`)

All three popups appear **above** the Share / comment popup so typed content isn't lost.

1. **Similarity check** on post submit — server fn fetches recent posts in the same category, asks Gemini "is this substantially similar to any of these?". If yes, popup: *"This looks similar to another post. Still post?"* with the similar post shown. Options: **Don't post** (back to editing) / **It's different, continue** (publishes + silently flags for admin review).
2. **Image moderation** on Art & Media upload — server fn sends image to Gemini vision. If flagged: *"This might be inappropriate. Still continue?"*. Cancel / Continue (publishes + silently flags for admin).
3. **Text content moderation** on every post and comment submission — server fn runs Gemini against the text for hate / abuse / harassment. If flagged: warning popup with Cancel / Continue. Continue publishes + silently notifies admin. Cannot be bypassed (server-side enforced — even if popup is skipped, server fn re-checks).

The existing local `kindness.ts` keyword list stays as a fast first pass before the AI call.

## Technical section

**Database migration (single file):**

- `ALTER TABLE posts ADD COLUMN updated_at timestamptz, ADD COLUMN flagged_for_review boolean default false, ADD COLUMN flag_reason text`
- `ALTER TABLE comments ADD COLUMN updated_at timestamptz, ADD COLUMN flagged_for_review boolean default false, ADD COLUMN flag_reason text`
- `ALTER TABLE categories ADD COLUMN prompt text` (so admin-edited categories carry their archive prompt)
- New `suggestions` table (id, user_id, content, created_at, status). RLS: users insert own; admin select/delete all; users select own.
- New `app_settings` table (key text pk, value jsonb). Seed `{ search_enabled: false }`. RLS: anyone read; admin write.
- Extend `notifications.type` usage with new string values: `pinned`, `removed_post`, `removed_comment`, `suggestion`, `flagged_post`, `flagged_comment`, `like_post_group`, `like_comment_group`. Add nullable `reason text`, `count int default 1`.
- Drop `weekly_prompts` table.
- Update `notify_on_like` trigger: instead of inserting a new row per like, upsert the latest "like_post_group"/"like_comment_group" notification for that owner+post/comment, increment `count`, bump `created_at` to now, set `read=false`.
- New trigger on `posts` UPDATE: if `is_pinned` flips to true, insert a `pinned` notification for the owner.

**Server functions (new, under `src/lib/`):**

- `moderation.functions.ts` — `moderateText`, `moderateImage`, `findSimilarPost`. All use `LOVABLE_API_KEY` against `https://ai.gateway.lovable.dev` with `google/gemini-2.5-flash` (text) and `google/gemini-2.5-flash` (multimodal for image). Return `{ flagged: boolean, reason?: string, similarPost?: {...} }`.
- `account.functions.ts` — `deleteMyAccount` (auth-protected; cascades likes/comments/posts then admin client deletes the auth user).
- `admin.functions.ts` — `adminDeletePost({id, reason})`, `adminDeleteComment({id, reason})` — write the notification with reason then delete.

**Client routes touched:** `auth.tsx`, `index.tsx`, `posts.tsx`, `my-posts.tsx`, `notifications.tsx`, `admin.tsx`, new `suggestions.tsx`.

**Components touched/new:** `Header.tsx` (hamburger + badge), `ShareModal.tsx` (preselect category, edit mode, similarity/image/text moderation popups stacked above), `PostCard.tsx` (edit pencil, edited tag, natural-size image), new `EditCommentInline`, new `SuggestionModal`, new `AdminDeleteReasonModal`, new `MobileMenu`, `ConfirmModal.tsx` (dim Delete, drop star).

**Asset:** new generated `unsaid-icon.png` (speech bubble + scribble) used as logo + favicon.

## Risks / things to flag

- **Google-only auth is destructive** for any existing email/password users you've created. The admin trigger keys off the literal email `aatikahzaidi@gmail.com`, so as long as you sign in with that Gmail you'll keep admin.
- **AI moderation costs**: every post submission makes 1–2 Gemini calls (text + similarity), every Art & Media upload makes 1 vision call. For a student leadership project this should be well within free Lovable AI usage, but worth knowing.
- **Like grouping changes notification semantics**: old per-like notifications already in the DB will stay as-is; new ones will be grouped.

If this all looks right, approve and I'll build it in one pass. If you want anything cut or tweaked, tell me which numbered section.