import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/lib/auth/session";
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
    const [quota, setQuota] = useState<TokenQuotaState | null>(null);

    const read = useCallback(() => {
        if (!userId) {
            setQuota(null);
            return;
        }
        setQuota(getLocalTokenQuota(userId, tier));
    }, [tier, userId]);

    useEffect(() => {
        if (!userId) {
            setQuota(null);
            return;
        }

        let cancelled = false;
        read();

        void syncTokenQuotaJwt(userId, tier, session?.token).then((synced) => {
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
    }, [read, session?.token, tier, userId]);

    return quota;
}

export default useTokenQuota;
