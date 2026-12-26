import { FILE_CONSTANTS } from '@/lib/constants';

export const extract4FramesFromGrid = async (file: Blob | File, maxWidth = FILE_CONSTANTS.MAX_WIDTH, quality = FILE_CONSTANTS.COMPRESSION_QUALITY): Promise<Blob[]> => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.src = url;

        img.onload = () => {
            const width = img.width;
            const height = img.height;
            const frameWidth = width / 2;
            const frameHeight = height / 2;

            let targetWidth = frameWidth;
            let targetHeight = frameHeight;

            if (targetWidth > maxWidth || targetHeight > maxWidth) {
                if (targetWidth > targetHeight) {
                    targetHeight = Math.round((targetHeight * maxWidth) / targetWidth);
                    targetWidth = maxWidth;
                } else {
                    targetWidth = Math.round((targetWidth * maxWidth) / targetHeight);
                    targetHeight = maxWidth;
                }
            }

            const blobs: Blob[] = [];
            const positions = [
                { x: 0, y: 0 },
                { x: frameWidth, y: 0 },
                { x: 0, y: frameHeight },
                { x: frameWidth, y: frameHeight }
            ];

            let processedCount = 0;

            positions.forEach((pos, index) => {
                const canvas = document.createElement("canvas");
                canvas.width = targetWidth;
                canvas.height = targetHeight;
                const ctx = canvas.getContext("2d");

                if (!ctx) {
                    URL.revokeObjectURL(url);
                    reject(new Error("Failed to get canvas context"));
                    return;
                }

                ctx.drawImage(img, pos.x, pos.y, frameWidth, frameHeight, 0, 0, targetWidth, targetHeight);

                canvas.toBlob((blob) => {
                    if (blob) {
                        blobs[index] = blob;
                        processedCount++;
                        if (processedCount === 4) {
                            URL.revokeObjectURL(url);
                            resolve(blobs);
                        }
                    } else {
                        URL.revokeObjectURL(url);
                        reject(new Error("Failed to create blob from canvas"));
                    }
                }, "image/jpeg", quality);
            });
        };

        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("Failed to load image for grid extraction"));
        };
    });
};

export const createGridFromBlobs = async (blobs: Blob[], maxWidth = FILE_CONSTANTS.MAX_WIDTH, quality = FILE_CONSTANTS.COMPRESSION_QUALITY): Promise<Blob> => {
    return new Promise((resolve, reject) => {
        if (blobs.length !== 4) {
            reject(new Error("Grid creation requires exactly 4 blobs"));
            return;
        }

        const images: HTMLImageElement[] = [];
        let loadedCount = 0;

        const checkAllLoaded = () => {
            if (loadedCount === 4) drawGrid();
        };

        blobs.forEach((blob, index) => {
            const img = new Image();
            img.src = URL.createObjectURL(blob);
            img.onload = () => {
                loadedCount++;
                checkAllLoaded();
            };
            img.onerror = () => reject(new Error(`Failed to load blob at index ${index}`));
            images[index] = img;
        });

        const drawGrid = () => {
            try {
                const baseWidth = images[0].width;
                const baseHeight = images[0].height;
                const quadWidth = baseWidth;
                const quadHeight = baseHeight;
                let canvasWidth = quadWidth * 2;
                let canvasHeight = quadHeight * 2;

                if (canvasWidth > maxWidth || canvasHeight > maxWidth) {
                    if (canvasWidth > canvasHeight) {
                        canvasHeight = Math.round((canvasHeight * maxWidth) / canvasWidth);
                        canvasWidth = maxWidth;
                    } else {
                        canvasWidth = Math.round((canvasWidth * maxWidth) / canvasHeight);
                        canvasHeight = maxWidth;
                    }
                }

                const canvas = document.createElement("canvas");
                canvas.width = canvasWidth;
                canvas.height = canvasHeight;
                const ctx = canvas.getContext("2d");

                if (!ctx) {
                    reject(new Error("Failed to get canvas context"));
                    return;
                }

                const drawWidth = canvasWidth / 2;
                const drawHeight = canvasHeight / 2;

                ctx.drawImage(images[0], 0, 0, drawWidth, drawHeight);
                ctx.drawImage(images[1], drawWidth, 0, drawWidth, drawHeight);
                ctx.drawImage(images[2], 0, drawHeight, drawWidth, drawHeight);
                ctx.drawImage(images[3], drawWidth, drawHeight, drawWidth, drawHeight);

                canvas.toBlob((blob) => {
                    images.forEach(img => URL.revokeObjectURL(img.src));
                    if (blob) resolve(blob);
                    else reject(new Error("Failed to create blob from grid canvas"));
                }, "image/jpeg", quality);
            } catch (e) {
                reject(e);
            }
        };
    });
};