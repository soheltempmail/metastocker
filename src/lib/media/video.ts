import { FILE_CONSTANTS } from '@/lib/constants';

export const extractVideoFrame = async (file: Blob | File, maxWidth: number = FILE_CONSTANTS.MAX_WIDTH, seekRatio: number = FILE_CONSTANTS.VIDEO_SEEK_RATIO): Promise<Blob> => {
    return new Promise((resolve, reject) => {
        const video = document.createElement("video");
        video.preload = "metadata";
        video.muted = true;

        video.onloadedmetadata = () => {
            let seekTime = video.duration * seekRatio;
            if (!isFinite(seekTime)) seekTime = 0;
            video.currentTime = seekTime;
        };

        video.onseeked = () => {
            const canvas = document.createElement("canvas");
            let width = video.videoWidth;
            let height = video.videoHeight;

            if (width > maxWidth || height > maxWidth) {
                if (width > height) {
                    height = Math.round((height * maxWidth) / width);
                    width = maxWidth;
                } else {
                    width = Math.round((width * maxWidth) / height);
                    height = maxWidth;
                }
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
                reject(new Error("Failed to get canvas context"));
                return;
            }

            ctx.drawImage(video, 0, 0, width, height);

            canvas.toBlob(
                (blob) => {
                    if (blob) resolve(blob);
                    else reject(new Error("Failed to extract video frame"));
                    URL.revokeObjectURL(video.src);
                },
                "image/jpeg",
                0.7
            );
        };

        video.onerror = () => {
            URL.revokeObjectURL(video.src);
            reject(new Error("Failed to load video"));
        };

        video.src = URL.createObjectURL(file);
    });
};

export const extractMultipleVideoFrames = async (file: Blob | File, count: number = FILE_CONSTANTS.VIDEO_FRAME_COUNT): Promise<Blob[]> => {
    const ratios: number[] = [];
    for (let i = 1; i <= count; i++) {
        ratios.push(i / (count + 1));
    }
    return Promise.all(ratios.map(ratio => extractVideoFrame(file, FILE_CONSTANTS.MAX_WIDTH, ratio)));
};