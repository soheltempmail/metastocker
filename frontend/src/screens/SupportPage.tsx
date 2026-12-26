import { useState } from "react";
import { Link } from "react-router-dom";
import Breadcrumbs from "@/components/ui/Breadcrumbs";
import {
    ArrowLeft,
    Check,
    Copy,
    ExternalLink,
    Globe,
    Key,
    LifeBuoy,
    Mail,
    MessageCircle,
    Share2,
    Sparkles,
} from "lucide-react";

const WHATSAPP_NUMBER = "+8801580375966";
const WHATSAPP_URL = "https://wa.me/8801580375966";
const SUPPORT_EMAIL = "hellosarowarhn@gmail.com";
const FACEBOOK_URL = "https://www.facebook.com/sarowarhn/";
const WEBSITE_DISPLAY = "hellosaro.site";
const WEBSITE_URL = "https://hellosaro.site";

export default function SupportPage() {
    const [copiedField, setCopiedField] = useState<"email" | "whatsapp" | null>(null);

    const handleCopy = (value: string, field: "email" | "whatsapp") => {
        navigator.clipboard?.writeText(value);
        setCopiedField(field);
        setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1800);
    };

    return (
        <div className="flex-1 min-h-0 p-3 sm:p-5 overflow-y-auto custom-scrollbar">
            <div className="max-w-3xl mx-auto space-y-4">
                <Breadcrumbs items={[{ label: "Support" }]} />
                <div className="flex items-center gap-3">
                    <Link
                        to="/generator"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-semibold text-slate-300 hover:text-white transition-colors"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Back</span>
                    </Link>
                    <div>
                        <h1 className="text-lg sm:text-xl font-black text-white">Support</h1>
                        <p className="text-xs text-slate-400">Get help with your account, API keys, or subscription</p>
                    </div>
                </div>

                <div className="card-modern p-5 sm:p-6 space-y-5">
                    <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
                            <LifeBuoy className="w-5 h-5" />
                        </div>
                        <div className="space-y-1">
                            <h2 className="text-sm font-bold text-white">Contact Support</h2>
                            <p className="text-xs text-slate-400 leading-relaxed">
                                Need help with your Pro upgrade, account access, or metadata workflow? Reach out directly through any channel below.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* WhatsApp */}
                        <div className="rounded-2xl border border-emerald-500/25 bg-[#0b1814] p-4 flex flex-col justify-between gap-3">
                            <div className="space-y-1">
                                <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                                    <MessageCircle className="w-4 h-4 text-emerald-400" />
                                    <span>WhatsApp</span>
                                </div>
                                <p className="text-xs font-semibold text-slate-200">{WHATSAPP_NUMBER}</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <a
                                    href={WHATSAPP_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 hover:opacity-95 transition-opacity"
                                >
                                    <span>Message</span>
                                    <ExternalLink className="w-3 h-3" />
                                </a>
                                <button
                                    type="button"
                                    onClick={() => handleCopy(WHATSAPP_NUMBER, "whatsapp")}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-semibold text-slate-200 transition-colors"
                                >
                                    {copiedField === "whatsapp" ? (
                                        <>
                                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                                            <span className="text-emerald-300">Copied</span>
                                        </>
                                    ) : (
                                        <>
                                            <Copy className="w-3.5 h-3.5 text-slate-400" />
                                            <span>Copy</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>

                        {/* Email */}
                        <div className="rounded-2xl border border-sky-500/25 bg-[#0d1620] p-4 flex flex-col justify-between gap-3">
                            <div className="space-y-1">
                                <div className="flex items-center gap-2 text-xs font-bold text-sky-300">
                                    <Mail className="w-4 h-4 text-sky-400" />
                                    <span>Email</span>
                                </div>
                                <p className="text-xs font-semibold text-slate-200 truncate">{SUPPORT_EMAIL}</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <a
                                    href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Meta Stocker Support")}`}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/20 border border-sky-400/35 text-sky-200 hover:bg-sky-500/30 font-bold text-xs transition-colors"
                                >
                                    <Mail className="w-3.5 h-3.5" />
                                    <span>Send Email</span>
                                </a>
                                <button
                                    type="button"
                                    onClick={() => handleCopy(SUPPORT_EMAIL, "email")}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-semibold text-slate-200 transition-colors"
                                >
                                    {copiedField === "email" ? (
                                        <>
                                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                                            <span className="text-emerald-300">Copied</span>
                                        </>
                                    ) : (
                                        <>
                                            <Copy className="w-3.5 h-3.5 text-slate-400" />
                                            <span>Copy</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>

                        {/* Facebook */}
                        <a
                            href={FACEBOOK_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-2xl border border-indigo-500/25 bg-[#101422] p-4 hover:border-indigo-400/50 transition-colors flex items-center justify-between gap-3 group"
                        >
                            <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-2 text-xs font-bold text-indigo-300">
                                    <Share2 className="w-4 h-4 text-indigo-400" />
                                    <span>Facebook</span>
                                </div>
                                <p className="text-xs text-slate-300 truncate">facebook.com/sarowarhn</p>
                            </div>
                            <ExternalLink className="w-4 h-4 text-slate-500 group-hover:text-indigo-300 shrink-0 transition-colors" />
                        </a>

                        {/* Website */}
                        <a
                            href={WEBSITE_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-2xl border border-teal-500/25 bg-[#0c1918] p-4 hover:border-teal-400/50 transition-colors flex items-center justify-between gap-3 group"
                        >
                            <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-2 text-xs font-bold text-teal-300">
                                    <Globe className="w-4 h-4 text-teal-400" />
                                    <span>Website</span>
                                </div>
                                <p className="text-xs text-slate-300 truncate">{WEBSITE_DISPLAY}</p>
                            </div>
                            <ExternalLink className="w-4 h-4 text-slate-500 group-hover:text-teal-300 shrink-0 transition-colors" />
                        </a>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Link
                        to="/generator/api"
                        className="rounded-2xl border border-amber-400/25 bg-[#17140e] p-4 hover:border-amber-400/45 transition-colors space-y-1.5"
                    >
                        <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
                            <Key className="w-4 h-4 text-amber-400" />
                            API Keys Setup
                        </div>
                        <p className="text-xs text-slate-400">
                            Add Gemini, OpenAI, OpenRouter, Mistral, or Groq keys for metadata generation.
                        </p>
                    </Link>

                    <Link
                        to="/generator"
                        className="rounded-2xl border border-emerald-400/25 bg-[#0b1814] p-4 hover:border-emerald-400/45 transition-colors space-y-1.5"
                    >
                        <div className="flex items-center gap-2 text-xs font-bold text-emerald-200">
                            <Sparkles className="w-4 h-4 text-emerald-400" />
                            Open Metadata
                        </div>
                        <p className="text-xs text-slate-400">
                            Return to your workspace to upload assets, edit metadata, and export CSV files.
                        </p>
                    </Link>
                </div>
            </div>
        </div>
    );
}
