import { useState, type ReactNode } from "react";
import { Settings, ChevronDown, ChevronUp, Key } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { Toggle } from "@/components/ui/Toggle";
import type { GeneratorSettings } from "@/lib/types";

interface ControlPanelProps {
    albumName: string;
    settings: GeneratorSettings;
    onAlbumNameChange: (name: string) => void;
    onSettingsChange: (settings: Partial<GeneratorSettings>) => void;
    onHide?: () => void;
    style?: React.CSSProperties;
    className?: string;
    footer?: ReactNode;
    onOpenApiKeys?: () => void;
    apiKeyCount?: number;
    providerCount?: number;
}

export function ControlPanel({
    albumName,
    settings,
    onAlbumNameChange,
    onSettingsChange,
    style,
    className = "",
    footer,
    onOpenApiKeys,
    apiKeyCount = 0,
    providerCount = 0,
}: ControlPanelProps) {
    const [collapsed, setCollapsed] = useState(false);

    return (
        <div style={style} className={`relative w-full shrink-0 md:h-full z-10 ${className}`}>
            <aside className="card-modern h-auto md:h-full overflow-visible md:overflow-y-auto animate-slideInLeft !p-2.5 sm:!p-3">
                {/* Panel Header */}
                <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-white/[0.08] relative">
                    <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-md bg-gradient-to-br from-emerald-400 via-teal-400 to-emerald-500 flex items-center justify-center shrink-0 shadow-sm text-slate-950">
                            <Settings className="w-3.5 h-3.5 text-slate-950" />
                        </div>
                        <h2 className="text-xs sm:text-sm font-bold tracking-tight text-white">Control Panel</h2>
                    </div>
                    <button
                        onClick={() => setCollapsed(!collapsed)}
                        className="md:hidden p-1 hover:bg-white/[0.08] rounded-lg transition-colors text-slate-300"
                    >
                        {collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                    </button>
                </div>

                {/* Main Options Container */}
                <div className={`space-y-2.5 ${collapsed ? 'hidden md:block' : 'block'}`}>
                    {/* API Keys (above album name) */}
                    {onOpenApiKeys && (
                        <button
                            type="button"
                            onClick={onOpenApiKeys}
                            title={
                                apiKeyCount > 0
                                    ? `${apiKeyCount} API ${apiKeyCount === 1 ? "key" : "keys"} across ${providerCount} ${providerCount === 1 ? "provider" : "providers"}`
                                    : "Configure AI Providers and API keys"
                            }
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-gradient-to-r from-amber-500/20 via-amber-400/10 to-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-200 shadow-md shadow-amber-500/20 hover:border-amber-300/60 hover:from-amber-500/30 hover:to-amber-400/30 hover:text-amber-100 hover:shadow-amber-400/30 hover:scale-[1.01] active:scale-[0.99] transition-all"
                        >
                            <Key className="w-3.5 h-3.5 text-amber-400" />
                            <span>API Keys</span>
                            {apiKeyCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30 leading-none">
                                    {apiKeyCount}/{providerCount}
                                </span>
                            )}
                        </button>
                    )}

                    {/* Section 1: Folder Info */}
                    <div className="p-2.5 border border-amber-400/25 rounded-xl bg-amber-950/10">
                        <h3 className="text-xs font-bold text-amber-200 mb-1.5 flex items-center gap-1.5">
                            <svg className="w-3.5 h-3.5 shrink-0 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                            </svg>
                            Folder Info
                        </h3>
                        <Input
                            value={albumName}
                            onChange={(e) => onAlbumNameChange(e.target.value)}
                            placeholder="Enter folder name"
                            label="Folder Name"
                            labelClassName="!text-[11px] !text-amber-200/85 !font-semibold"
                            className="text-xs py-1.5 px-2.5 !bg-[#17140e] !border-amber-400/25 !text-slate-100 placeholder:!text-slate-500 focus:!border-amber-400/60 focus:!ring-amber-400/25"
                        />
                    </div>

                    {/* Section 2: Metadata Length */}
                    <div className="p-2.5 border border-cyan-400/20 rounded-xl bg-slate-900/50">
                        <h3 className="text-xs font-bold text-cyan-200 mb-2 flex items-center gap-1.5">
                            <svg className="w-3.5 h-3.5 shrink-0 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                            </svg>
                            Metadata Length
                        </h3>
                        <div className="space-y-2">
                            {/* Title Length */}
                            <div className="rounded-lg border border-sky-400/25 bg-sky-950/15 p-2">
                                <div className="flex justify-between items-center mb-1">
                                    <label className="text-[11px] font-semibold text-sky-200 flex items-center gap-1.5">
                                        <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                                        Title Length
                                    </label>
                                    <div className="flex items-center gap-1 bg-[#0b151e] border border-sky-400/30 rounded-md px-1.5 py-0.5 focus-within:ring-1 focus-within:ring-sky-400/45 focus-within:border-sky-400/60 shadow-sm">
                                        <input
                                            type="number"
                                            min="50"
                                            max="200"
                                            value={settings.titleLimit || ''}
                                            onChange={(e) => {
                                                const val = e.target.value === '' ? 0 : Number(e.target.value);
                                                onSettingsChange({ titleLimit: val });
                                            }}
                                            onBlur={() => {
                                                const clamped = Math.min(Math.max(settings.titleLimit || 50, 50), 200);
                                                onSettingsChange({ titleLimit: clamped });
                                            }}
                                            className="w-8 text-[11px] font-bold text-right bg-transparent text-slate-100 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                        />
                                        <span className="text-[10px] text-sky-200/70 font-medium select-none">chars</span>
                                    </div>
                                </div>

                                <input
                                    type="range"
                                    min="50"
                                    max="200"
                                    value={Math.min(Math.max(settings.titleLimit || 50, 50), 200)}
                                    onChange={(e) => onSettingsChange({ titleLimit: Number(e.target.value) })}
                                    className="w-full h-1.5 bg-sky-900/60 rounded-lg appearance-none cursor-pointer accent-sky-400"
                                />
                                <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                                    <span>50</span>
                                    <span>200</span>
                                </div>
                            </div>

                            {/* Description Length */}
                            <div className="rounded-lg border border-emerald-400/25 bg-emerald-950/15 p-2">
                                <div className="flex justify-between items-center mb-1">
                                    <label className="text-[11px] font-semibold text-emerald-200 flex items-center gap-1.5">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                        Description Length
                                    </label>
                                    <div className="flex items-center gap-1 bg-[#0b1814] border border-emerald-400/30 rounded-md px-1.5 py-0.5 focus-within:ring-1 focus-within:ring-emerald-400/45 focus-within:border-emerald-400/60 shadow-sm">
                                        <input
                                            type="number"
                                            min="50"
                                            max="200"
                                            value={settings.descriptionLimit || ''}
                                            onChange={(e) => {
                                                const val = e.target.value === '' ? 0 : Number(e.target.value);
                                                onSettingsChange({ descriptionLimit: val });
                                            }}
                                            onBlur={() => {
                                                const clamped = Math.min(Math.max(settings.descriptionLimit || 50, 50), 200);
                                                onSettingsChange({ descriptionLimit: clamped });
                                            }}
                                            className="w-8 text-[11px] font-bold text-right bg-transparent text-slate-100 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                        />
                                        <span className="text-[10px] text-emerald-200/70 font-medium select-none">chars</span>
                                    </div>
                                </div>

                                <input
                                    type="range"
                                    min="50"
                                    max="200"
                                    value={Math.min(Math.max(settings.descriptionLimit || 50, 50), 200)}
                                    onChange={(e) => onSettingsChange({ descriptionLimit: Number(e.target.value) })}
                                    className="w-full h-1.5 bg-emerald-900/60 rounded-lg appearance-none cursor-pointer accent-emerald-400"
                                />
                                <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                                    <span>50</span>
                                    <span>200</span>
                                </div>
                            </div>

                            {/* Keywords Count */}
                            <div className="rounded-lg border border-violet-400/25 bg-violet-950/15 p-2">
                                <div className="flex justify-between items-center mb-1">
                                    <label className="text-[11px] font-semibold text-violet-200 flex items-center gap-1.5">
                                        <span className="w-1.5 h-1.5 rounded-full bg-violet-400" />
                                        Keywords Count
                                    </label>
                                    <div className="flex items-center gap-1 bg-[#12111d] border border-violet-400/30 rounded-md px-1.5 py-0.5 focus-within:ring-1 focus-within:ring-violet-400/45 focus-within:border-violet-400/60 shadow-sm">
                                        <input
                                            type="number"
                                            min="3"
                                            max="50"
                                            value={settings.keywordsLimit || ''}
                                            onChange={(e) => {
                                                const val = e.target.value === '' ? 0 : Number(e.target.value);
                                                onSettingsChange({ keywordsLimit: val });
                                            }}
                                            onBlur={() => {
                                                const clamped = Math.min(Math.max(settings.keywordsLimit || 3, 3), 50);
                                                onSettingsChange({ keywordsLimit: clamped });
                                            }}
                                            className="w-7 text-[11px] font-bold text-right bg-transparent text-slate-100 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                        />
                                        <span className="text-[10px] text-violet-200/70 font-medium select-none">words</span>
                                    </div>
                                </div>

                                <input
                                    type="range"
                                    min="3"
                                    max="50"
                                    value={Math.min(Math.max(settings.keywordsLimit || 3, 3), 50)}
                                    onChange={(e) => onSettingsChange({ keywordsLimit: Number(e.target.value) })}
                                    className="w-full h-1.5 bg-violet-900/60 rounded-lg appearance-none cursor-pointer accent-violet-400"
                                />
                                <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                                    <span>3</span>
                                    <span>50</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Section 3: Advanced Options (collapsed by default) */}
                    <details className="border border-teal-400/25 rounded-xl bg-teal-950/10">
                        <summary className="flex items-center justify-between cursor-pointer list-none p-2.5 text-xs font-bold text-teal-200 hover:text-white">
                            <span className="flex items-center gap-1.5">
                                <svg className="w-3.5 h-3.5 shrink-0 text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                </svg>
                                Advanced Options
                            </span>
                            <ChevronDown size={12} className="text-teal-300" />
                        </summary>
                        <div className="space-y-2 px-2.5 pb-2.5">
                            <div className="rounded-lg border border-cyan-400/20 bg-[#0c161a]/80 p-2">
                                <h4 className="text-[11px] font-bold text-cyan-200 mb-1.5">Content Options</h4>
                                <div className="space-y-2">
                                    <Toggle
                                        checked={settings.useMultiFrames}
                                        onChange={(checked) => onSettingsChange({ useMultiFrames: checked })}
                                        label="Use Multiple Frames for Videos"
                                        labelClassName="text-[11px] font-semibold leading-snug cursor-pointer text-slate-200"
                                    />
                                </div>
                            </div>
                            <div className="rounded-lg border border-indigo-400/20 bg-[#10131e]/80 p-2">
                                <h4 className="text-[11px] font-bold text-indigo-200 mb-1.5">AI Options</h4>
                                <div className="space-y-2">
                                    <Toggle
                                        checked={settings.useMetadataContext}
                                        onChange={(checked) => onSettingsChange({ useMetadataContext: checked })}
                                        label="Use Metadata Context"
                                        labelClassName="text-[11px] font-semibold leading-snug cursor-pointer text-slate-200"
                                    />
                                    <Toggle
                                        checked={settings.singleWordKeywords}
                                        onChange={(checked) => onSettingsChange({ singleWordKeywords: checked })}
                                        label="Single-word Keywords"
                                        labelClassName="text-[11px] font-semibold leading-snug cursor-pointer text-slate-200"
                                    />
                                </div>
                            </div>
                        </div>
                    </details>
                </div>

                {/* Panel Footer */}
                {footer && (
                    <div className="mt-2.5 pt-2.5 border-t border-white/[0.08]">
                        {footer}
                    </div>
                )}
            </aside>
        </div>
    );
}
