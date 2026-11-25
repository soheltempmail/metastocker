import { useRef } from "react";
import { Upload } from "lucide-react";

interface EmptyStateProps {
    albumName: string;
    isDragging: boolean;
    isUnauthenticated: boolean;
    onDragOver: (e: React.DragEvent) => void;
    onDragEnter: (e: React.DragEvent) => void;
    onDragLeave: (e: React.DragEvent) => void;
    onDrop: (e: React.DragEvent) => void;
    onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onLoginRequired: () => void;
}

export function EmptyState({
    albumName,
    isDragging,
    isUnauthenticated,
    onDragOver,
    onDragEnter,
    onDragLeave,
    onDrop,
    onFileUpload,
    onLoginRequired,
}: EmptyStateProps) {
    const isAlbumNameValid = albumName.trim();
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const handleUploadButtonClick = () => {
        if (isUnauthenticated) {
            onLoginRequired();
            return;
        }
        if (!isAlbumNameValid) return;
        fileInputRef.current?.click();
    };

    return (
        <div
            className={`card-modern flex-1 flex flex-col items-center justify-center border-2 border-dashed transition-all animate-fadeIn p-4 sm:p-6 ${
                isDragging
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-white/10 hover:border-emerald-500/40 cursor-pointer'
            }`}
            onDragOver={onDragOver}
            onDragEnter={onDragEnter}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
        >
            <div className="text-center max-w-md mx-auto">
                <button
                    type="button"
                    onClick={handleUploadButtonClick}
                    disabled={!isAlbumNameValid && !isUnauthenticated}
                    aria-label={isUnauthenticated ? "Sign in to Upload" : "Select Files"}
                    className={`relative inline-block mb-6 sm:mb-8 transition-transform ${
                        !isAlbumNameValid && !isUnauthenticated
                            ? "cursor-not-allowed opacity-80"
                            : "cursor-pointer hover:scale-105 active:scale-95"
                    }`}
                >
                    <div className="absolute inset-0 bg-emerald-500/20 rounded-3xl blur-2xl opacity-50 animate-pulse"></div>
                    <div className="relative w-24 h-24 sm:w-32 sm:h-32 rounded-3xl bg-gradient-to-br from-emerald-400 via-teal-400 to-emerald-500 flex items-center justify-center shadow-2xl shadow-emerald-500/25 border border-emerald-300/40 text-slate-950">
                        <Upload className="h-12 w-12 sm:h-16 sm:w-16 text-slate-950" />
                    </div>
                </button>
                <h2 className="text-2xl sm:text-3xl font-bold mb-2 sm:mb-3 bg-gradient-to-r from-white via-slate-100 to-slate-300 bg-clip-text text-transparent">
                    {!isAlbumNameValid ? "Let's Get Started" : "Select or Drag & Drop Media Files"}
                </h2>
                <p className="text-base sm:text-lg text-gray-300 mb-2">
                    {!isAlbumNameValid ? "Enter an album name to begin" : "Files are stored in your browser, not our server"}
                </p>

                <div className="my-4 sm:my-6 p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] backdrop-blur-md shadow-sm">
                    <p className="text-xs font-semibold text-gray-400 mb-3 uppercase tracking-wider">
                        Supported Media Formats
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                        <div className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                            <span className="font-bold uppercase text-[10px] tracking-wider text-emerald-400 mb-0.5">RASTER</span>
                            <span className="font-semibold text-gray-200">JPG, JPEG, PNG, WEBP</span>
                        </div>
                        <div className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-teal-500/10 border border-teal-500/20 text-teal-300">
                            <span className="font-bold uppercase text-[10px] tracking-wider text-teal-400 mb-0.5">SOURCE</span>
                            <span className="font-semibold text-gray-200">EPS, AI</span>
                        </div>
                        <div className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300">
                            <span className="font-bold uppercase text-[10px] tracking-wider text-amber-400 mb-0.5">VIDEO</span>
                            <span className="font-semibold text-gray-200">MP4, MOV</span>
                        </div>
                    </div>
                </div>

                <div className="flex justify-center">
                    <button
                        type="button"
                        onClick={handleUploadButtonClick}
                        disabled={!isAlbumNameValid && !isUnauthenticated}
                        className={`inline-flex items-center justify-center gap-2 px-8 py-3.5 font-extrabold text-sm sm:text-base rounded-xl shadow-xl transition-all ${
                            !isAlbumNameValid
                                ? "bg-gray-600 cursor-not-allowed text-gray-400"
                                : "bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 text-slate-950 shadow-md shadow-emerald-500/25 border border-emerald-300/40 cursor-pointer hover:scale-105 active:scale-95"
                        }`}
                    >
                        <Upload className="w-5 h-5 text-slate-950" />
                        <span>{isUnauthenticated ? "Sign in to Upload" : "Select Files"}</span>
                    </button>

                    <input
                        ref={fileInputRef}
                        id="file-upload"
                        type="file"
                        className="hidden"
                        multiple
                        accept="image/png,image/jpeg,image/jpg,image/webp,image/eps,application/postscript,application/illustrator,application/photoshop,.eps,.ai,.psd,.mov,.mp4,image/*,video/*"
                        onChange={onFileUpload}
                        disabled={!isAlbumNameValid || isUnauthenticated}
                    />
                </div>
            </div>
        </div>
    );
}
