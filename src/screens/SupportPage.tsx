import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, Copy, Key, LifeBuoy, Mail, Sparkles } from "lucide-react";

const SUPPORT_EMAIL = "soheltempmail@gmail.com";

export default function SupportPage() {
    const [copied, setCopied] = useState(false);

    const handleCopyEmail = () => {
        navigator.clipboard?.writeText(SUPPORT_EMAIL);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
    };

    return (
        <div className="flex-1 min-h-0 p-3 sm:p-5 overflow-y-auto custom-scrollbar">
            <div className="max-w-3xl mx-auto space-y-4">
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

                <div className="card-modern p-5 sm:p-6 space-y-4">
                    <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
                            <LifeBuoy className="w-5 h-5" />
                        </div>
                        <div className="space-y-1">
                            <h2 className="text-sm font-bold text-white">Contact Support</h2>
                            <p className="text-xs text-slate-400 leading-relaxed">
                                Need help with your Pro upgrade, account access, or metadata workflow? Reach out directly by email.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        <a
                            href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Meta Stocker Support")}`}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 hover:opacity-95 transition-opacity"
                        >
                            <Mail className="w-3.5 h-3.5" />
                            <span>Email {SUPPORT_EMAIL}</span>
                        </a>
                        <button
                            type="button"
                            onClick={handleCopyEmail}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-semibold text-slate-200 transition-colors"
                        >
                            {copied ? (
                                <>
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    <span className="text-emerald-300">Copied</span>
                                </>
                            ) : (
                                <>
                                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                                    <span>Copy Email</span>
                                </>
                            )}
                        </button>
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
                            Open Generator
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
