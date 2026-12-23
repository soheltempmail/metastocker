import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import ActionPanel from "@/components/generator/ActionPanel";
import Navbar from "@/components/navbar/Navbar";
import HomeNavbar from "@/components/navbar/HomeNavbar";
import AmbientGlows from "@/components/layout/AmbientGlows";
import NotFoundContent from "@/components/ui/NotFoundContent";
import { RoutePageSkeleton } from "@/components/ui/PageSkeletons";
import HomePage from "@/screens/HomePage";
import { saveSession } from "@/lib/auth/session";
import { REQUIRE_LOGIN } from "@/lib/config/features";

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
const ProfilePage = lazy(() => import("@/screens/ProfilePage"));
const SubscriptionPage = lazy(() => import("@/screens/SubscriptionPage"));
const SupportPage = lazy(() => import("@/screens/SupportPage"));
const AdminLoginPage = lazy(() => import("@/screens/admin/AdminLoginPage"));
const AdminLayout = lazy(() => import("@/screens/admin/AdminLayout"));
const AdminDashboardPage = lazy(() => import("@/screens/admin/AdminDashboardPage"));
const AdminPaymentsPage = lazy(() => import("@/screens/admin/AdminPaymentsPage"));
const AdminUsersPage = lazy(() => import("@/screens/admin/AdminUsersPage"));
const AdminUserProfilePage = lazy(() => import("@/screens/admin/AdminUserProfilePage"));
const AdminTierLimitsPage = lazy(() => import("@/screens/admin/AdminTierLimitsPage"));

function PageFallback({ pathname }: { pathname: string }) {
  return <RoutePageSkeleton pathname={pathname} />;
}

function AppLayout() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const isHome = pathname === "/";
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  // Global URL token listener: if user logs in via OAuth redirect, capture session and navigate to /generator
  useEffect(() => {
    const params = new URLSearchParams(search);
    const token = params.get("token");
    if (token) {
      const email = params.get("email") || "";
      const userId = params.get("user_id") || `user-${Date.now()}`;
      const tier = params.get("tier") || "free";
      const lastName = params.get("last_name") || undefined;
      const image = params.get("image") || undefined;
      saveSession({
        token,
        user: { id: userId, email, tier, lastName, image },
      });
      navigate("/generator", { replace: true });
    }
  }, [search, navigate]);

  if (isAdminRoute) {
    return (
      <Suspense fallback={<PageFallback pathname={pathname} />}>
        <Routes>
          <Route path="/admin" element={<AdminLoginPage />} />
          <Route path="/admin/*" element={<AdminLayout />}>
            <Route path="dashboard" element={<AdminDashboardPage />} />
            <Route path="payments" element={<AdminPaymentsPage />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="users/:userId/profile" element={<AdminUserProfilePage />} />
            <Route path="tier-limits" element={<AdminTierLimitsPage />} />
            <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
          </Route>
        </Routes>
      </Suspense>
    );
  }

  return (
    <div className="h-full w-full flex flex-col bg-[#0d1512] text-slate-100 transition-colors overflow-hidden">
      {isHome ? <HomeNavbar /> : <Navbar />}
      <div className={`flex-1 flex min-h-0 overflow-hidden relative ${isHome ? "p-0 gap-0" : "p-1 md:p-1.5 gap-1 md:gap-1.5"}`}>
        {!isHome && <ActionPanel />}
        <main className="relative flex-1 min-w-0 flex flex-col h-full overflow-y-auto overflow-x-hidden">
          {!isHome && <AmbientGlows />}
          <div className="relative z-10 flex flex-1 min-h-0 flex-col">
          <Suspense fallback={<PageFallback pathname={pathname} />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/generator" element={<GeneratorPage />} />
              <Route path="/generator/api" element={<ApiKeysPage />} />
              <Route path="/generator/api/:providerId" element={<ApiKeysPage />} />
              <Route path="/folder" element={<AlbumsPage />} />
              <Route path="/albums" element={<Navigate to="/folder" replace />} />
              <Route path="/events" element={<EventsPage />} />
              <Route path="/prompts" element={<PromptsPage />} />
              <Route path="/upscaler" element={<UpscalerPage />} />
              <Route path="/stock-tracker" element={<StockTrackerPage />} />
              <Route path="/login" element={REQUIRE_LOGIN ? <LoginPage /> : <Navigate to="/generator" replace />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/subscription" element={<SubscriptionPage />} />
              <Route path="/support" element={<SupportPage />} />
              <Route path="/google-callback" element={<GoogleCallbackPage />} />
              <Route path="/api/auth/callback/google" element={<GoogleCallbackPage />} />
              <Route path="*" element={<NotFoundContent />} />
            </Routes>
          </Suspense>
          </div>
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
