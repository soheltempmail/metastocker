import type { GetServerSideProps } from "next";
import dynamic from "next/dynamic";
import { AppShellSkeleton } from "@/components/ui/PageSkeletons";

// The app is a react-router SPA. Rendering it only on the client avoids
// useNavigate/Link being evaluated without a <Router> during SSR/prerender.
const App = dynamic(() => import("@/App"), {
  ssr: false,
  loading: () => <AppShellSkeleton />,
});

export default function Page() {
  return <App />;
}

// Cache the user-agnostic SPA HTML shell at the CDN edge while revalidating browsers on deploy.
export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400");
  return { props: {} };
};
