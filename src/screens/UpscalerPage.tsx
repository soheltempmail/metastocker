
import { useState, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import {
  Image as ImageIcon,
  ArrowDown,
  Download,
  Upload,
  Sparkles,
  Check,
  Maximize2,
  Folder,
} from "lucide-react";

export default function UpscalerPage() {
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [scale, setScale] = useState<number>(2);
  const [mode, setMode] = useState<"photo" | "vector" | "commercial">("photo");
  const [enhancedUrl, setEnhancedUrl] = useState<string | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [sliderPosition, setSliderPosition] = useState(50);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      handleSelectFile(files[0]);
    }
  };

  const handleSelectFile = (file: File) => {
    setSelectedFile(file);
    const url = URL.createObjectURL(file);
    setOriginalUrl(url);
    setEnhancedUrl(null);
  };

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleSelectFile(file);
    }
  }, []);

  const handleEnhance = async () => {
    if (!selectedFile || !originalUrl) return;
    setIsProcessing(true);
    // Simulate AI model processing time
    await new Promise((resolve) => setTimeout(resolve, 1500));
    setEnhancedUrl(originalUrl);
    setIsProcessing(false);
  };

  return (
    <div className="min-h-0 flex-1 bg-gray-50/50 p-4 md:p-6 dark:bg-gray-950 overflow-y-auto">
      <div className="max-w-7xl mx-auto mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
          <Maximize2 className="h-6 w-6 text-emerald-400" />
          AI Image & Vector Upscaler
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            v2.0
          </span>
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Super-resolution enhancement for stock photography submissions and vector illustrations.
        </p>
      </div>

      <div className="max-w-7xl mx-auto space-y-6">
        {/* Drag & Drop Upload Zone */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer transition-all ${
            dragging
              ? "border-purple-600 bg-purple-50/50 dark:bg-purple-950/20 shadow-lg shadow-purple-500/10"
              : "border-gray-200 dark:border-gray-800 bg-white/80 dark:bg-gray-900/50 hover:border-purple-300 dark:hover:border-purple-700"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/svg+xml,.eps,.ai"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="flex flex-col items-center">
            <div className="w-14 h-14 rounded-2xl bg-purple-500/10 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center mb-3">
              {dragging ? <Upload className="h-7 w-7 animate-bounce" /> : <ImageIcon className="h-7 w-7" />}
            </div>
            <p className="text-base font-semibold text-gray-900 dark:text-white">
              {selectedFile ? selectedFile.name : "Drop your image or vector here"}
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {selectedFile
                ? `${(selectedFile.size / 1024 / 1024).toFixed(2)} MB • Ready to upscale`
                : "Supports JPG, PNG, WebP, SVG, and EPS up to 50MB"}
            </p>
            <button
              type="button"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-purple-500 transition-colors"
            >
              Browse Files
            </button>
          </div>
        </div>

        {/* Controls Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Scale Selector */}
          <div className="rounded-2xl border border-gray-200/80 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-3">Scale Multiplier</h3>
            <div className="grid grid-cols-3 gap-2">
              {[2, 4, 8].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setScale(s)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold transition-all ${
                    scale === s
                      ? "bg-purple-600 text-white shadow-md shadow-purple-500/20"
                      : "border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                  }`}
                >
                  <span>{s}x</span>
                  {scale === s && <Check className="h-4 w-4" />}
                </button>
              ))}
            </div>
          </div>

          {/* Enhancement Mode */}
          <div className="rounded-2xl border border-gray-200/80 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-3">Enhancement Preset</h3>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "photo", label: "Photo & Realistic" },
                { id: "vector", label: "Vector Lines" },
                { id: "commercial", label: "Commercial Boost" },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id as any)}
                  className={`rounded-xl py-2 px-1 text-center text-xs font-semibold transition-all ${
                    mode === m.id
                      ? "bg-purple-600 text-white shadow-md shadow-purple-500/20"
                      : "border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Process Button */}
        {selectedFile && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleEnhance}
              disabled={isProcessing}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-purple-500/25 hover:opacity-95 disabled:opacity-50 transition-all"
            >
              <Sparkles className="h-4 w-4" />
              {isProcessing ? "Processing Upscale..." : `Upscale ${scale}x Now`}
            </button>
          </div>
        )}

        {/* Before / After Preview */}
        {originalUrl && (
          <div className="rounded-2xl border border-gray-200/80 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <ImageIcon className="h-5 w-5 text-purple-600" />
                Comparison Preview
              </h3>
              {enhancedUrl && (
                <a
                  href={enhancedUrl}
                  download={`upscaled-${scale}x-${selectedFile?.name || "image"}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Enhanced
                </a>
              )}
            </div>

            <div className="relative h-80 w-full overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-900 select-none">
              <img
                src={originalUrl}
                alt="Original"
                className="absolute inset-0 w-full h-full object-contain"
              />
              {enhancedUrl && (
                <div
                  className="absolute inset-y-0 right-0 overflow-hidden"
                  style={{ width: `${100 - sliderPosition}%` }}
                >
                  <img
                    src={enhancedUrl}
                    alt="Enhanced"
                    className="absolute inset-y-0 right-0 h-full max-w-none object-contain"
                    style={{ width: "100%", transform: `translateX(${100 - sliderPosition}%)` }}
                  />
                </div>
              )}

              {/* Badges */}
              <div className="absolute top-3 left-3 px-2 py-1 rounded bg-black/60 text-white text-[11px] font-medium backdrop-blur-xs">
                Original
              </div>
              {enhancedUrl && (
                <div className="absolute top-3 right-3 px-2 py-1 rounded bg-purple-600/80 text-white text-[11px] font-bold backdrop-blur-xs">
                  Enhanced {scale}x
                </div>
              )}
            </div>

            {enhancedUrl && (
              <div className="mt-4 flex items-center gap-3">
                <span className="text-xs text-gray-500">Split View:</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={sliderPosition}
                  onChange={(e) => setSliderPosition(Number(e.target.value))}
                  className="flex-1 accent-purple-600"
                />
                <span className="text-xs font-mono text-gray-500">{sliderPosition}%</span>
              </div>
            )}
          </div>
        )}

        {/* Quick Links */}
        <div className="rounded-2xl border border-gray-200/80 bg-white p-5 dark:border-gray-800 dark:bg-gray-900 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
            <ArrowDown className="h-4 w-4 text-purple-600" />
            <span>Ready to tag and commercialize your upscaled assets?</span>
          </div>
          <div className="flex gap-2">
            <Link
              to="/generator"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/40"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Open Generator
            </Link>
            <Link
              to="/albums"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-purple-600 hover:bg-purple-50 dark:text-purple-400 dark:hover:bg-purple-950/40"
            >
              <Folder className="h-3.5 w-3.5" />
              View Albums
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
