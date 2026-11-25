import { supabase } from "@/lib/supabase";

export interface UploadResult {
  url: string;
  path: string;
  error?: string;
}

/**
 * Uploads an image to Supabase Storage.
 *
 * @param file The file or blob to upload
 * @param bucket Target storage bucket ('payments' or 'images')
 * @param folder Subfolder path inside the bucket (e.g. 'screenshots' or 'uploads')
 * @returns {Promise<UploadResult>} Public URL and file path, or error
 */
export async function uploadImageToSupabase(
  file: File | Blob,
  bucket: "payments" | "images" = "payments",
  folder: string = "screenshots"
): Promise<UploadResult> {
  try {
    const ext = file instanceof File ? (file.name.split(".").pop() || "png") : "png";
    const cleanExt = ext.toLowerCase().replace(/[^a-z0-9]/g, "");
    const randomId = Math.random().toString(36).substring(2, 10);
    const fileName = `${folder}/${Date.now()}-${randomId}.${cleanExt}`;

    const { data, error } = await supabase.storage
      .from(bucket)
      .upload(fileName, file, {
        cacheControl: "3600",
        upsert: false,
      });

    if (error) {
      console.error("[Supabase Storage] Upload error:", error);
      return { url: "", path: "", error: error.message };
    }

    const { data: publicUrlData } = supabase.storage
      .from(bucket)
      .getPublicUrl(data.path);

    return {
      url: publicUrlData.publicUrl,
      path: data.path,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown upload error";
    console.error("[Supabase Storage] Unexpected error:", message);
    return { url: "", path: "", error: message };
  }
}

/**
 * Specialized helper for uploading payment confirmation screenshots.
 */
export async function uploadPaymentScreenshot(
  file: File | Blob,
  userId?: string
): Promise<UploadResult> {
  const folder = userId ? `screenshots/${userId}` : "screenshots";
  return uploadImageToSupabase(file, "payments", folder);
}
