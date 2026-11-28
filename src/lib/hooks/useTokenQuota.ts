import { useCallback, useEffect, useState } from "react";
import { getCachedSession, useSession } from "@/lib/auth/session";
import { ENFORCE_CREDITS } from "@/lib/config/features";
import {
    getLocalTokenQuota,
    syncTokenQuotaJwt,
    type TokenQuotaState,
} from "@/lib/generator/tokenQuota";

/** Daily AI generation tokens for the signed-in user, kept in sync with local + JWT quota. */
export function useTokenQuota(): TokenQuotaState | null {
    const session = useSession();
    const userId = session?.user?.id;
    const tier = session?.user?.tier || "free";

    const [quota, setQuota] = useState<TokenQuotaState | null>(() => {
        if (!ENFORCE_CREDITS || !userId) return null;
        return getLocalTokenQuota(userId, tier);
    });

    const read = useCallback(() => {
        if (!ENFORCE_CREDITS) {
            setQuota(null);
            return;
        }
        const active = session || getCachedSession();
        const activeId = active?.user?.id;
        const activeTier = active?.user?.tier || "free";
        if (!activeId) {
            setQuota(null);
            return;
        }
        setQuota(getLocalTokenQuota(activeId, activeTier));
    }, [session]);

    useEffect(() => {
        if (!ENFORCE_CREDITS) {
            setQuota(null);
            return;
        }
        const active = session || getCachedSession();
        const activeId = active?.user?.id;
        const activeTier = active?.user?.tier || "free";
        if (!activeId) {
            setQuota(null);
            return;
        }

        let cancelled = false;
        read();

        void syncTokenQuotaJwt(activeId, activeTier, active?.token).then((synced) => {
            if (!cancelled) setQuota(synced);
        });

        window.addEventListener("taggen-tokens-change", read);
        window.addEventListener("taggen-auth-change", read);
        window.addEventListener("storage", read);
        return () => {
            cancelled = true;
            window.removeEventListener("taggen-tokens-change", read);
            window.removeEventListener("taggen-auth-change", read);
            window.removeEventListener("storage", read);
        };
    }, [read, session, tier, userId]);

    return quota;
}

export default useTokenQuota;
