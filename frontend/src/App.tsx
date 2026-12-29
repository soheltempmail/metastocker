import { lazy, Suspense, useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from "react-router-dom";
import ActionPanel from "@/components/generator/ActionPanel";
import Navbar from "@/components/navbar/Navbar";
import HomeNavbar from "@/components/navbar/HomeNavbar";
import AmbientGlows from "@/components/layout/AmbientGlows";
import NotFoundContent from "@/components/ui/NotFoundContent";
import { RoutePageSkeleton } from "@/components/ui/PageSkeletons";
import HomePage from "@/screens/HomePage";

// Lazily load pages so the initial bundle remains ultra-lightweight
const GeneratorPage = lazy(() => import("@/screens/GeneratorPage"));
const ApiKeysPage = lazy(() => import("@/screens/ApiKeysPage"));
const LoginPage = lazy(() => import("@/screens/LoginPage"));
const AlbumsPage = lazy(() => import("@/screens/AlbumsPage"));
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

function RedirectWithSearch({ to }: { to: string }) {
  const { search } = useLocation();
  return <Navigate to={`${to}${search}`} replace />;
}

function LegacyApiRedirect() {
  const { providerId } = useParams();
  const { search } = useLocation();
  const target = providerId ? `/metadata/api/${providerId}` : "/metadata/api";
  return <Navigate to={`${target}${search}`} replace />;
}

function AppLayout() {
  const { pathname } = useLocation();
  const isHome = pathname === "/";
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const isGenerator = pathname === "/metadata";
  const [hasVisitedGenerator, setHasVisitedGenerator] = useState(isGenerator);

  useEffect(() => {
    if (isGenerator && !hasVisitedGenerator) {
      setHasVisitedGenerator(true);
    }
  }, [isGenerator, hasVisitedGenerator]);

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
          {hasVisitedGenerator && (
            <div className={isGenerator ? "flex flex-1 min-h-0 flex-col" : "hidden"}>
              <Suspense fallback={<PageFallback pathname="/metadata" />}>
                <GeneratorPage isActive={isGenerator} />
              </Suspense>
            </div>
          )}
          <Suspense fallback={<PageFallback pathname={pathname} />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/metadata" element={null} />
              <Route path="/metadata/api" element={<ApiKeysPage />} />
              <Route path="/metadata/api/:providerId" element={<ApiKeysPage />} />
              <Route path="/generator" element={<RedirectWithSearch to="/metadata" />} />
              <Route path="/generator/api" element={<LegacyApiRedirect />} />
              <Route path="/generator/api/:providerId" element={<LegacyApiRedirect />} />
              <Route path="/folder" element={<AlbumsPage />} />
              <Route path="/albums" element={<Navigate to="/folder" replace />} />
              <Route path="/login" element={<LoginPage />} />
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
