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

interface DualRangeControlProps {
    label: string;
    unit: string;
    minBound: number;
    maxBound: number;
    minValue: number;
    maxValue: number;
    onChange: (nextMin: number, nextMax: number) => void;
    containerClass: string;
    labelClass: string;
    dotClass: string;
    badgeClass: string;
    unitClass: string;
    trackClass: string;
    fillClass: string;
    thumbColor: string;
    inputWidthClass?: string;
}

function DualRangeControl({
    label,
    unit,
    minBound,
    maxBound,
    minValue,
    maxValue,
    onChange,
    containerClass,
    labelClass,
    dotClass,
    badgeClass,
    unitClass,
    trackClass,
    fillClass,
    thumbColor,
    inputWidthClass = "w-7",
}: DualRangeControlProps) {
    const safeMax = Math.min(Math.max(maxValue || minBound, minBound), maxBound);
    const safeMin = Math.min(Math.max(minValue || minBound, minBound), safeMax);
    const span = Math.max(1, maxBound - minBound);
    const leftPct = ((safeMin - minBound) / span) * 100;
    const widthPct = ((safeMax - safeMin) / span) * 100;

    return (
        <div className={`rounded-lg border p-2 ${containerClass}`}>
            <div className="flex justify-between items-center gap-1 mb-2">
                <label className={`text-[11px] font-semibold flex items-center gap-1.5 min-w-0 truncate ${labelClass}`}>
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
                    <span className="truncate">{label}</span>
                </label>
                <div className={`flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 shadow-sm shrink-0 ${badgeClass}`}>
                    <input
                        type="number"
                        min={minBound}
                        max={safeMax}
                        value={minValue || ""}
                        aria-label={`${label} minimum`}
                        onChange={(e) => {
                            const raw = e.target.value === "" ? 0 : Number(e.target.value);
                            onChange(raw, safeMax);
                        }}
                        onBlur={() => {
                            const clamped = Math.min(Math.max(minValue || minBound, minBound), safeMax);
                            onChange(clamped, safeMax);
                        }}
                        className={`${inputWidthClass} text-[11px] font-bold text-right bg-transparent text-slate-100 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`}
                    />
                    <span className={`text-[10px] font-semibold select-none px-0.5 ${unitClass}`}>–</span>
                    <input
                        type="number"
                        min={safeMin}
                        max={maxBound}
                        value={maxValue || ""}
                        aria-label={`${label} maximum`}
                        onChange={(e) => {
                            const raw = e.target.value === "" ? 0 : Number(e.target.value);
                            onChange(safeMin, raw);
                        }}
                        onBlur={() => {
                            const clamped = Math.min(Math.max(maxValue || minBound, safeMin), maxBound);
                            onChange(safeMin, clamped);
                        }}
                        className={`${inputWidthClass} text-[11px] font-bold text-right bg-transparent text-slate-100 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`}
                    />
                    <span className={`text-[10px] font-medium select-none ml-0.5 ${unitClass}`}>{unit}</span>
                </div>
            </div>

            <div className="relative h-4 flex items-center" style={{ ["--range-thumb" as string]: thumbColor }}>
                <div className={`absolute inset-x-0 h-1.5 rounded-lg ${trackClass}`} />
                <div
                    className={`absolute h-1.5 rounded-lg ${fillClass}`}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                />
                <input
                    type="range"
                    min={minBound}
                    max={maxBound}
                    value={safeMin}
                    aria-label={`${label} minimum slider`}
                    onChange={(e) => {
                        const next = Math.min(Number(e.target.value), safeMax);
                        onChange(next, safeMax);
                    }}
                    className="dual-range-input absolute inset-x-0 w-full h-4 z-20"
                />
                <input
                    type="range"
                    min={minBound}
                    max={maxBound}
                    value={safeMax}
                    aria-label={`${label} maximum slider`}
                    onChange={(e) => {
                        const next = Math.max(Number(e.target.value), safeMin);
                        onChange(safeMin, next);
                    }}
                    className="dual-range-input absolute inset-x-0 w-full h-4 z-30"
                />
            </div>

            <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                <span>{minBound}</span>
                <span>{maxBound}</span>
            </div>
        </div>
    );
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

    const titleMax = settings.titleLimit || 120;
    const titleMin = settings.titleMin ?? Math.min(titleMax, Math.max(50, Math.min(80, Math.round(titleMax * 0.8))));

    const descMax = settings.descriptionLimit || 120;
    const descMin = settings.descriptionMin ?? Math.min(descMax, Math.max(50, Math.min(80, Math.round(descMax * 0.8))));

    const kwMax = settings.keywordsLimit || 50;
    const kwMin = settings.keywordsMin ?? Math.min(kwMax, Math.max(3, Math.round(kwMax * 0.8)));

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
                            <DualRangeControl
                                label="Title"
                                unit="ch"
                                minBound={50}
                                maxBound={200}
                                minValue={titleMin}
                                maxValue={titleMax}
                                onChange={(nextMin, nextMax) =>
                                    onSettingsChange({ titleMin: nextMin, titleLimit: nextMax })
                                }
                                containerClass="border-sky-400/25 bg-sky-950/15"
                                labelClass="text-sky-200"
                                dotClass="bg-sky-400"
                                badgeClass="bg-[#0b151e] border-sky-400/30"
                                unitClass="text-sky-200/70"
                                trackClass="bg-sky-900/60"
                                fillClass="bg-sky-400"
                                thumbColor="#38bdf8"
                                inputWidthClass="w-7"
                            />

                            <DualRangeControl
                                label="Description"
                                unit="ch"
                                minBound={50}
                                maxBound={200}
                                minValue={descMin}
                                maxValue={descMax}
                                onChange={(nextMin, nextMax) =>
                                    onSettingsChange({ descriptionMin: nextMin, descriptionLimit: nextMax })
                                }
                                containerClass="border-emerald-400/25 bg-emerald-950/15"
                                labelClass="text-emerald-200"
                                dotClass="bg-emerald-400"
                                badgeClass="bg-[#0b1814] border-emerald-400/30"
                                unitClass="text-emerald-200/70"
                                trackClass="bg-emerald-900/60"
                                fillClass="bg-emerald-400"
                                thumbColor="#34d399"
                                inputWidthClass="w-7"
                            />

                            <DualRangeControl
                                label="Keywords"
                                unit="kw"
                                minBound={3}
                                maxBound={50}
                                minValue={kwMin}
                                maxValue={kwMax}
                                onChange={(nextMin, nextMax) =>
                                    onSettingsChange({ keywordsMin: nextMin, keywordsLimit: nextMax })
                                }
                                containerClass="border-violet-400/25 bg-violet-950/15"
                                labelClass="text-violet-200"
                                dotClass="bg-violet-400"
                                badgeClass="bg-[#12111d] border-violet-400/30"
                                unitClass="text-violet-200/70"
                                trackClass="bg-violet-900/60"
                                fillClass="bg-violet-400"
                                thumbColor="#a78bfa"
                                inputWidthClass="w-6"
                            />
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
