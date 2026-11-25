import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from "react-router-dom";
import ActionPanel from "@/components/generator/ActionPanel";
import Navbar from "@/components/navbar/Navbar";
import HomePage from "@/screens/HomePage";
import { saveSession } from "@/lib/auth/session";

// Lazily load pages so the initial bundle remains ultra-lightweight
const GeneratorPage = lazy(() => import("@/screens/GeneratorPage"));
const ApiKeysPage = lazy(() => import("@/screens/ApiKeysPage"));
const LoginPage = lazy(() => import("@/screens/LoginPage"));
const AlbumsPage = lazy(() => import("@/screens/AlbumsPage"));
const EventsPage = lazy(() => import("@/screens/EventsPage"));
const PromptsPage = lazy(() => import("@/screens/PromptsPage"));
const UpscalerPage = lazy(() => import("@/screens/UpscalerPage"));
const StockTrackerPage = lazy(() => import("@/screens/StockTrackerPage"));
const GoogleCallbackPage = lazy(() => import("@/screens/GoogleCallbackPage"));

function PageFallback() {
  return (
    <div className="flex-1 min-h-[50vh] flex items-center justify-center">
      <div className="w-6 h-6 border-2 border-emerald-400/20 border-t-emerald-400 rounded-full animate-spin" />
    </div>
  );
}

function AppLayout() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const isHome = pathname === "/";

  // Global URL token listener: if user logs in via OAuth redirect, capture session and navigate to /generator
  useEffect(() => {
    const params = new URLSearchParams(search);
    const token = params.get("token");
    if (token) {
      const email = params.get("email") || "";
      const userId = params.get("user_id") || `user-${Date.now()}`;
      saveSession({
        token,
        user: { id: userId, email, tier: "free" },
      });
      navigate("/generator", { replace: true });
    }
  }, [search, navigate]);

  return (
    <div className="h-full w-full flex flex-col bg-[#09110d] text-slate-100 transition-colors overflow-hidden">
      <Navbar />
      <div className={`flex-1 flex min-h-0 overflow-hidden relative ${isHome ? "p-0 gap-0" : "p-1 md:p-1.5 gap-1 md:gap-1.5"}`}>
        {!isHome && <ActionPanel />}
        <main className="flex-1 min-w-0 flex flex-col h-full overflow-y-auto overflow-x-hidden">
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/generator" element={<GeneratorPage />} />
              <Route path="/generator/api" element={<ApiKeysPage />} />
              <Route path="/generator/api/:providerId" element={<ApiKeysPage />} />
              <Route path="/albums" element={<AlbumsPage />} />
              <Route path="/events" element={<EventsPage />} />
              <Route path="/prompts" element={<PromptsPage />} />
              <Route path="/upscaler" element={<UpscalerPage />} />
              <Route path="/stock-tracker" element={<StockTrackerPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/google-callback" element={<GoogleCallbackPage />} />
              <Route path="/api/auth/callback/google" element={<GoogleCallbackPage />} />
            </Routes>
          </Suspense>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppLayout />
    </BrowserRouter>
  );
}
