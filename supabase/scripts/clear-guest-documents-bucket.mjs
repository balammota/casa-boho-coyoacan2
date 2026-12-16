/**
 * Vacía el bucket Storage `guest-documents` usando la API (Supabase ya no permite
 * DELETE directo sobre storage.objects desde SQL).
 *
 * Uso (desde la raíz del repo):
 *   SUPABASE_URL="https://xxx.supabase.co" SUPABASE_SERVICE_ROLE_KEY="eyJ..." node supabase/scripts/clear-guest-documents-bucket.mjs
 *
 * Puedes copiar la URL del proyecto y la service_role key de:
 *   Supabase → Project Settings → API
 */

import { createClient } from "@supabase/supabase-js";

const BUCKET = "guest-documents";

const url =
  process.env.SUPABASE_URL?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

if (!url || !key) {
  console.error(
    "Faltan SUPABASE_URL (o NEXT_PUBLIC_SUPABASE_URL) y SUPABASE_SERVICE_ROLE_KEY."
  );
  process.exit(1);
}

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function joinPath(prefix, name) {
  return prefix ? `${prefix}/${name}` : name;
}

/** Carpeta “virtual”: sin id de objeto (solo en listado). */
function isLikelyFolder(entry) {
  return entry.id == null;
}

async function deleteFilesAtPrefix(prefix) {
  const { data: items, error } = await supabase.storage
    .from(BUCKET)
    .list(prefix, { limit: 1000, offset: 0, sortBy: { column: "name", order: "asc" } });

  if (error) throw error;
  if (!items?.length) return 0;

  let removed = 0;

  for (const entry of items) {
    const path = joinPath(prefix, entry.name);
    if (isLikelyFolder(entry)) {
      removed += await deleteFilesAtPrefix(path);
    }
  }

  const filePaths = items
    .filter((e) => !isLikelyFolder(e))
    .map((e) => joinPath(prefix, e.name));

  if (filePaths.length > 0) {
    const { error: rmErr } = await supabase.storage.from(BUCKET).remove(filePaths);
    if (rmErr) throw rmErr;
    removed += filePaths.length;
  }

  return removed;
}

async function main() {
  console.log(`Vacía bucket "${BUCKET}" en ${url}…`);
  const n = await deleteFilesAtPrefix("");
  console.log(`Listo. Objetos eliminados (aprox.): ${n}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
