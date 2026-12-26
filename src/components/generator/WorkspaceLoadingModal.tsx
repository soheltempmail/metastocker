import { CheckCircle2, Circle, FolderOpen, KeyRound, Loader2, ShieldCheck } from "lucide-react";

export type WorkspaceCheckStep = "session" | "providers" | "workspace";

export interface WorkspaceLoadingModalProps {
    isOpen: boolean;
    currentStep: WorkspaceCheckStep;
    albumName?: string;
}

const CHECK_STEPS: Array<{
    id: WorkspaceCheckStep;
    label: string;
    hint: string;
    icon: typeof ShieldCheck;
}> = [
    {
        id: "session",
        label: "Checking login session",
        hint: "Verifying your account status",
        icon: ShieldCheck,
    },
    {
        id: "providers",
        label: "Checking API keys & quota",
        hint: "Loading provider keys and daily credits",
        icon: KeyRound,
    },
    {
        id: "workspace",
        label: "Loading workspace folder",
        hint: "Preparing your browser storage and files",
        icon: FolderOpen,
    },
];

export default function WorkspaceLoadingModal({
    isOpen,
    currentStep,
    albumName,
}: WorkspaceLoadingModalProps) {
    if (!isOpen) return null;

    const activeIndex = CHECK_STEPS.findIndex((step) => step.id === currentStep);

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm animate-fadeIn" />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="workspace-loading-title"
                className="relative w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-gray-900/95 shadow-2xl animate-scaleIn"
            >
                <div className="pointer-events-none absolute -top-20 left-1/2 h-44 w-64 -translate-x-1/2 rounded-full bg-emerald-500/15 blur-3xl" />

                <div className="relative flex items-start gap-3 border-b border-white/10 p-5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 text-emerald-300 ring-1 ring-inset ring-emerald-500/30">
                        <Loader2 size={19} className="animate-spin" />
                    </div>
                    <div className="min-w-0">
                        <h2 id="workspace-loading-title" className="text-base font-bold text-white">
                            Checking workspace
                        </h2>
                        <p className="mt-0.5 truncate text-xs text-slate-400">
                            {albumName
                                ? `Preparing folder "${albumName}"…`
                                : "Preparing your generator workspace…"}
                        </p>
                    </div>
                </div>

                <div className="relative space-y-1.5 p-5">
                    {CHECK_STEPS.map((step, index) => {
                        const status =
                            index < activeIndex
                                ? "done"
                                : index === activeIndex
                                  ? "active"
                                  : "pending";
                        const Icon = step.icon;

                        return (
                            <div
                                key={step.id}
                                className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors ${
                                    status === "active"
                                        ? "border-emerald-500/30 bg-emerald-500/10"
                                        : "border-white/[0.06] bg-white/[0.02]"
                                }`}
                            >
                                <Icon
                                    size={15}
                                    className={
                                        status === "pending"
                                            ? "shrink-0 text-slate-500"
                                            : "shrink-0 text-emerald-400"
                                    }
                                />
                                <div className="min-w-0 flex-1">
                                    <p
                                        className={`text-xs font-semibold ${
                                            status === "pending" ? "text-slate-400" : "text-white"
                                        }`}
                                    >
                                        {step.label}
                                    </p>
                                    <p className="truncate text-[10px] text-slate-500">{step.hint}</p>
                                </div>
                                {status === "done" ? (
                                    <CheckCircle2 size={15} className="shrink-0 text-emerald-400" />
                                ) : status === "active" ? (
                                    <Loader2 size={15} className="shrink-0 animate-spin text-emerald-400" />
                                ) : (
                                    <Circle size={15} className="shrink-0 text-slate-600" />
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
