import { KeyRound, UploadCloud, Cpu, Download } from "lucide-react";

const STEPS = [
    {
        number: "01",
        icon: KeyRound,
        title: "Add API Keys",
        body: "Encrypted in browser IndexedDB with zero server storage.",
    },
    {
        number: "02",
        icon: UploadCloud,
        title: "Upload Assets",
        body: "Drag & drop photos, vectors, or videos in batch folders.",
    },
    {
        number: "03",
        icon: Cpu,
        title: "AI Generation",
        body: "Automated vision analysis produces commercial titles & 50 tags.",
    },
    {
        number: "04",
        icon: Download,
        title: "Export CSV",
        body: "Pre-formatted CSV ready for instant agency uploading.",
    },
];

export default function HomeProcess() {
    return (
        <section className="px-4 sm:px-6 max-w-5xl mx-auto w-full mb-16">
            <div className="p-7 sm:p-9 rounded-2xl bg-[#13171e] border border-white/[0.08] shadow-lg">
                <div className="text-center mb-8">
                    <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-widest">Workflow</span>
                    <h2 className="text-xl sm:text-2xl font-bold text-white mt-1">Simple 4-Step Process</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 relative">
                    {STEPS.map(({ number, icon: Icon, title, body }) => (
                        <div
                            key={number}
                            className="flex flex-col items-center sm:items-start text-center sm:text-left p-4 rounded-xl bg-white/[0.02] border border-white/5 hover:border-emerald-500/20 transition-all group"
                        >
                            <div className="flex items-center justify-between w-full mb-3">
                                <span className="text-xs font-black text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-md">
                                    {number}
                                </span>
                                <Icon className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 transition-colors" />
                            </div>
                            <h3 className="text-sm font-bold text-white mb-1 group-hover:text-emerald-300 transition-colors">{title}</h3>
                            <p className="text-xs text-slate-400 leading-relaxed">{body}</p>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}
