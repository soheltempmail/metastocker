/**
 * Soft ambient lighting used across the app, mirroring the home page:
 * one bloom on the left, breathing room, then one on the right.
 */
export default function AmbientGlows() {
    return (
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
            <div className="absolute top-0 -left-20 sm:-left-10 w-[500px] sm:w-[650px] h-[480px] bg-gradient-to-br from-emerald-500/12 via-teal-500/06 to-transparent blur-[140px] rounded-full" />
            <div className="absolute top-[45%] -right-20 sm:-right-10 w-[500px] sm:w-[650px] h-[480px] bg-gradient-to-bl from-emerald-500/11 via-teal-500/06 to-transparent blur-[140px] rounded-full" />
            <div className="absolute bottom-0 -left-20 sm:-left-10 w-[500px] sm:w-[650px] h-[480px] bg-gradient-to-tr from-emerald-500/12 via-teal-500/06 to-transparent blur-[140px] rounded-full" />
        </div>
    );
}
