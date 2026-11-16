import { getSupabase, MEDIA_BUCKET } from "../supabase";

const MAX_EDGE = 1800;

/** Shrinks a phone/camera photo to a web-friendly size and converts it to WebP (JPEG as a fallback). */
export async function prepareImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Prohlížeč nepodporuje úpravu obrázků.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const toBlob = (type: string, quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

  let blob = await toBlob("image/webp", 0.86);
  if (!blob || blob.type !== "image/webp") blob = await toBlob("image/jpeg", 0.88);
  if (!blob) throw new Error("Fotku se nepodařilo zpracovat.");
  return blob;
}

/** Uploads a photo and returns its public URL. `folder` just keeps the bucket tidy. */
export async function uploadImage(folder: string, file: File): Promise<string> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Databáze není nastavena.");
  if (!file.type.startsWith("image/")) throw new Error("Vyberte prosím obrázek (JPG, PNG nebo WebP).");

  const blob = await prepareImage(file);
  const ext = blob.type === "image/webp" ? "webp" : "jpg";
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;

  const { error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(path, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false });
  if (error) throw new Error(`Nahrání se nezdařilo: ${error.message}`);

  return supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

const MARKER = `/storage/v1/object/public/${MEDIA_BUCKET}/`;

/** True while a product, a page photo or the gallery still points at this photo. */
async function isImageReferenced(url: string): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return true;
  const [settings, products, extra] = await Promise.all([
    supabase.from("site_settings").select("value"),
    supabase.from("products").select("id", { count: "exact", head: true }).eq("image_url", url),
    // the further photos of a product
    supabase.from("products").select("id", { count: "exact", head: true }).contains("images", [url]),
  ]);
  // if we cannot tell, keep the file: a leftover photo is harmless, a broken one is not
  if (settings.error || products.error || extra.error) return true;
  if ((products.count ?? 0) > 0 || (extra.count ?? 0) > 0) return true;
  return JSON.stringify(settings.data ?? []).includes(url);
}

/**
 * Best-effort cleanup of a photo we uploaded earlier; never throws.
 * Photos can be shared (e.g. a product photo that is also in the gallery), so the file is
 * only deleted once nothing refers to it any more. Call this AFTER saving the new state.
 */
export async function removeImageByUrl(url: string | null | undefined): Promise<void> {
  try {
    const supabase = getSupabase();
    if (!supabase || !url) return;
    const i = url.indexOf(MARKER);
    if (i === -1) return;
    if (await isImageReferenced(url)) return;
    const path = decodeURIComponent(url.slice(i + MARKER.length).split("?")[0]);
    await supabase.storage.from(MEDIA_BUCKET).remove([path]);
  } catch {
    /* cleanup only */
  }
}
