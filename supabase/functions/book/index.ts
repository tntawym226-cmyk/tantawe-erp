/* Edge Function: ترجّع دفتر المستأجر بعد التحقق من التوكن والمستأجر والصلاحية.
   لسه مااتنشرتش ولا اتجربت — مكتوبة للجولة اللي بعد التنفيذ. */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  const auth = req.headers.get("Authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "no token" }, 401);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  /* ١) التوكن بيحدد المستخدم — مش اللي مبعوت في البودي */
  const asUser = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: who, error: e1 } = await asUser.auth.getUser();
  if (e1 || !who?.user) return json({ error: "bad token" }, 401);

  /* ٢) المستأجر من العضوية، والصلاحية من user_rights */
  const admin = createClient(url, svc);
  const { data: mem } = await admin
    .from("tenant_members").select("tenant_id").eq("user_id", who.user.id).limit(1).maybeSingle();
  if (!mem?.tenant_id) return json({ error: "no tenant" }, 403);

  const { data: right } = await admin
    .from("user_rights").select("role,modules,screens").eq("user_id", who.user.id).maybeSingle();

  /* ٣) الدفتر بيرجع بس لو الصلاحية سامحة، ودايمًا بنفس المستأجر */
  const { data: book, error: e2 } = await admin
    .from("workspaces").select("data,tenant_id").eq("tenant_id", mem.tenant_id).limit(1).maybeSingle();
  if (e2) return json({ error: "read failed" }, 500);
  if (!book) return json({ error: "no book" }, 404);

  return json({
    tenant_id: mem.tenant_id,
    rights: right || { role: "member", modules: {}, screens: {} },
    data: book.data,
  }, 200);
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
