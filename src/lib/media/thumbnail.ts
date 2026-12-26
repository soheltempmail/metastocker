import { FILE_CONSTANTS } from '@/lib/constants';

export const createThumbnailDataUrl = async (file: Blob | File, maxWidth = 300): Promise<string> => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.src = url;

        img.onload = () => {
            let width = img.width;
            let height = img.height;

            if (width > maxWidth) {
                height = Math.round((height * maxWidth) / width);
                width = maxWidth;
            }

            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");

            if (!ctx) {
                URL.revokeObjectURL(url);
                reject(new Error("Failed to get canvas context"));
                return;
            }

            ctx.drawImage(img, 0, 0, width, height);
            URL.revokeObjectURL(url);
            resolve(canvas.toDataURL("image/jpeg", 0.8));
        };

        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("Failed to load image"));
        };
    });
};

/**
 * Creates a small thumbnail Blob from a file, used for viewing and for
 * sending to the AI vision provider. The original file is kept separately.
 */
export const createThumbnail = (file: Blob | File, maxWidth = 300, quality = 0.8): Promise<Blob> => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.src = url;

        img.onload = () => {
            let width = img.width;
            let height = img.height;

            if (width > maxWidth) {
                height = Math.round((height * maxWidth) / width);
                width = maxWidth;
            }

            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");

            if (!ctx) {
                URL.revokeObjectURL(url);
                reject(new Error("Failed to get canvas context"));
                return;
            }

            const isPng = file.type === "image/png" || ('name' in file && typeof file.name === "string" && file.name.toLowerCase().endsWith(".png"));

            if (isPng) {
                ctx.clearRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);
                URL.revokeObjectURL(url);

                canvas.toBlob((blob) => {
                    if (blob) resolve(blob);
                    else reject(new Error("PNG thumbnail creation failed"));
                }, "image/png");
            } else {
                ctx.drawImage(img, 0, 0, width, height);
                URL.revokeObjectURL(url);

                canvas.toBlob((blob) => {
                    if (blob) resolve(blob);
                    else reject(new Error("Thumbnail creation failed"));
                }, "image/jpeg", quality);
            }
        };

        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("Failed to load image"));
        };
    });
};

export const compressImage = async (file: Blob | File, maxWidth = FILE_CONSTANTS.MAX_WIDTH, quality = FILE_CONSTANTS.COMPRESSION_QUALITY): Promise<Blob> => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.src = URL.createObjectURL(file);
        img.onload = () => {
            const canvas = document.createElement("canvas");
            let width = img.width;
            let height = img.height;

            if (width > maxWidth) {
                height = Math.round((height * maxWidth) / width);
                width = maxWidth;
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
                reject(new Error("Failed to get canvas context"));
                return;
            }
            ctx.drawImage(img, 0, 0, width, height);

            canvas.toBlob(
                (blob) => {
                    if (blob) resolve(blob);
                    else reject(new Error("Compression failed"));
                    URL.revokeObjectURL(img.src);
                },
                "image/jpeg",
                quality
            );
        };
        img.onerror = (e) => reject(e);
    });
};