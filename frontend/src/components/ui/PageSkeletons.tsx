import { useEffect, useState } from "react";

function Bone({ className = "" }: { className?: string }) {
    return <div className={`animate-pulse rounded-xl bg-white/[0.06] ${className}`} />;
}

export function GeneratorSkeleton() {
    return (
        <div className="flex flex-1 min-h-0 flex-col lg:flex-row gap-2 p-2">
            {/* Left control panel */}
            <div className="w-full lg:w-[270px] xl:w-[290px] shrink-0 rounded-2xl border border-white/[0.08] bg-[#13171e] p-4 space-y-4">
                <Bone className="h-9 w-full" />
                <Bone className="h-24 w-full" />
                <div className="space-y-2.5 pt-2">
                    <Bone className="h-4 w-28" />
                    <Bone className="h-8 w-full" />
                    <Bone className="h-8 w-full" />
                    <Bone className="h-8 w-full" />
                </div>
            </div>

            {/* Center file grid */}
            <div className="flex-1 min-w-0 rounded-2xl border border-white/[0.08] bg-[#13171e]/70 p-4 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <Bone className="h-8 w-24" />
                        <Bone className="h-8 w-28" />
                    </div>
                    <Bone className="h-8 w-32" />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                    {Array.from({ length: 8 }).map((_, i) => (
                        <div
                            key={i}
                            className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2 space-y-2"
                        >
                            <Bone className="aspect-square w-full rounded-lg" />
                            <Bone className="h-3.5 w-3/4" />
                            <Bone className="h-3 w-1/2" />
                        </div>
                    ))}
                </div>
            </div>

            {/* Right metadata inspector */}
            <div className="hidden lg:flex w-[320px] xl:w-[350px] shrink-0 rounded-2xl border border-white/[0.08] bg-[#13171e] p-4 flex-col gap-4">
                <Bone className="h-5 w-36" />
                <Bone className="h-10 w-full" />
                <Bone className="h-24 w-full" />
                <Bone className="h-32 w-full" />
                <div className="mt-auto flex gap-2">
                    <Bone className="h-9 flex-1" />
                    <Bone className="h-9 w-24" />
                </div>
            </div>
        </div>
    );
}

export function FolderGridSkeleton() {
    return (
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
                <div
                    key={i}
                    className="rounded-2xl border border-white/[0.08] bg-[#13171e] p-4 space-y-3"
                >
                    <div className="grid grid-cols-2 gap-2">
                        <Bone className="h-20 w-full rounded-lg" />
                        <Bone className="h-20 w-full rounded-lg" />
                    </div>
                    <Bone className="h-5 w-2/3" />
                    <div className="flex items-center justify-between pt-1">
                        <Bone className="h-3.5 w-20" />
                        <Bone className="h-8 w-20" />
                    </div>
                </div>
            ))}
        </div>
    );
}

export function FolderPageSkeleton() {
    return (
        <div className="flex-1 p-4 sm:p-6 max-w-7xl mx-auto w-full space-y-4">
            <div className="flex items-center justify-between gap-3">
                <div className="space-y-2">
                    <Bone className="h-7 w-40" />
                    <Bone className="h-4 w-64" />
                </div>
                <Bone className="h-10 w-36" />
            </div>
            <FolderGridSkeleton />
        </div>
    );
}

export function ApiKeysSkeleton() {
    return (
        <div className="mx-auto w-full max-w-4xl p-3 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
                <Bone className="h-8 w-36" />
                <Bone className="h-8 w-28" />
            </div>
            <div className="flex flex-wrap gap-2">
                {Array.from({ length: 5 }).map((_, i) => (
                    <Bone key={i} className="h-10 w-28" />
                ))}
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#13171e] p-5 space-y-4">
                <Bone className="h-6 w-48" />
                <Bone className="h-10 w-full" />
                <Bone className="h-10 w-full" />
                <div className="flex justify-end">
                    <Bone className="h-10 w-32" />
                </div>
            </div>
        </div>
    );
}

export function WorkspaceCardsSkeleton() {
    return (
        <div className="flex-1 p-4 sm:p-6 max-w-7xl mx-auto w-full space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-2">
                    <Bone className="h-7 w-48" />
                    <Bone className="h-4 w-72" />
                </div>
                <div className="flex gap-2">
                    <Bone className="h-9 w-28" />
                    <Bone className="h-9 w-32" />
                </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                    <div
                        key={i}
                        className="rounded-2xl border border-white/[0.08] bg-[#13171e] p-5 space-y-3"
                    >
                        <Bone className="h-5 w-1/2" />
                        <Bone className="h-4 w-full" />
                        <Bone className="h-4 w-4/5" />
                        <Bone className="h-9 w-28 mt-2" />
                    </div>
                ))}
            </div>
        </div>
    );
}

export function UpscalerSkeleton() {
    return (
        <div className="flex-1 p-4 sm:p-6 max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 rounded-2xl border border-white/[0.08] bg-[#13171e] p-6 flex flex-col justify-center items-center min-h-[360px] gap-4">
                <Bone className="h-16 w-16 rounded-2xl" />
                <Bone className="h-6 w-56" />
                <Bone className="h-4 w-72" />
                <Bone className="h-10 w-40" />
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#13171e] p-5 space-y-4">
                <Bone className="h-6 w-36" />
                <Bone className="h-10 w-full" />
                <Bone className="h-10 w-full" />
                <Bone className="h-20 w-full" />
                <Bone className="h-11 w-full" />
            </div>
        </div>
    );
}

export function AccountPageSkeleton() {
    return (
        <div className="flex-1 p-4 sm:p-6 max-w-4xl mx-auto w-full space-y-4">
            <div className="flex items-center justify-between">
                <Bone className="h-9 w-44" />
                <Bone className="h-9 w-24" />
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#13171e] p-6 space-y-5">
                <div className="flex items-center gap-4">
                    <Bone className="h-12 w-12 rounded-2xl" />
                    <div className="space-y-2 flex-1">
                        <Bone className="h-5 w-48" />
                        <Bone className="h-3.5 w-32" />
                    </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Bone className="h-24 w-full" />
                    <Bone className="h-24 w-full" />
                </div>
            </div>
        </div>
    );
}

export function AuthSkeleton() {
    return (
        <div className="flex-1 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#13171e] p-6 space-y-4">
                <Bone className="h-7 w-40 mx-auto" />
                <Bone className="h-4 w-56 mx-auto" />
                <Bone className="h-11 w-full" />
                <Bone className="h-10 w-full" />
                <Bone className="h-10 w-full" />
                <Bone className="h-11 w-full" />
            </div>
        </div>
    );
}

export function AdminSkeleton() {
    return (
        <div className="flex h-screen w-full bg-[#0d1512] p-4 gap-4">
            <div className="hidden md:flex w-60 shrink-0 rounded-2xl border border-white/[0.08] bg-[#13171e] p-4 flex-col gap-3">
                <Bone className="h-8 w-36 mb-2" />
                {Array.from({ length: 5 }).map((_, i) => (
                    <Bone key={i} className="h-10 w-full" />
                ))}
            </div>
            <div className="flex-1 min-w-0 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <Bone key={i} className="h-28 w-full rounded-2xl" />
                    ))}
                </div>
                <Bone className="h-96 w-full rounded-2xl" />
            </div>
        </div>
    );
}

export function RoutePageSkeleton({ pathname = "" }: { pathname?: string }) {
    if (pathname.startsWith("/admin")) return <AdminSkeleton />;
    if (pathname.startsWith("/metadata/api") || pathname.startsWith("/generator/api")) return <ApiKeysSkeleton />;
    if (pathname === "/metadata" || pathname === "/generator") return <GeneratorSkeleton />;
    if (pathname === "/folder" || pathname === "/albums") return <FolderPageSkeleton />;
    if (pathname === "/upscaler") return <UpscalerSkeleton />;
    if (pathname === "/login" || pathname === "/google-callback" || pathname === "/api/auth/callback/google") {
        return <AuthSkeleton />;
    }
    if (pathname === "/profile" || pathname === "/subscription" || pathname === "/support") {
        return <AccountPageSkeleton />;
    }
    return <WorkspaceCardsSkeleton />;
}

export function AppShellSkeleton() {
    // Keep initial render identical to SSR (empty pathname) to avoid hydration mismatch,
    // then refine to the route-specific skeleton after mount if still loading.
    const [pathname, setPathname] = useState("");

    useEffect(() => {
        setPathname(window.location.pathname);
    }, []);

    if (pathname.startsWith("/admin")) {
        return <AdminSkeleton />;
    }

    return (
        <div className="h-screen w-full flex flex-col bg-[#0d1512] text-slate-100 overflow-hidden">
            {/* Navbar skeleton */}
            <header className="h-14 sm:h-16 shrink-0 border-b border-white/[0.08] bg-[#0d1512] px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                    <Bone className="w-9 h-9 rounded-xl" />
                    <Bone className="h-6 w-32" />
                </div>
                <Bone className="h-8 w-24 hidden sm:block" />
                <Bone className="h-9 w-28" />
            </header>

            <div className="flex-1 flex min-h-0 overflow-hidden p-1 md:p-1.5 gap-1 md:gap-1.5">
                {/* Side ActionPanel skeleton */}
                <div className="hidden md:flex w-14 shrink-0 rounded-2xl border border-white/[0.08] bg-[#13171e] p-2 flex-col items-center gap-2.5">
                    {Array.from({ length: 5 }).map((_, i) => (
                        <Bone key={i} className="w-9 h-9 rounded-xl" />
                    ))}
                </div>

                <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
                    <RoutePageSkeleton pathname={pathname} />
                </main>
            </div>
        </div>
    );
}
