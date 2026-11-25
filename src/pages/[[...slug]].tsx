import type { GetServerSideProps } from "next";
import dynamic from "next/dynamic";

// The app is a react-router SPA. Rendering it only on the client avoids
// useNavigate/Link being evaluated without a <Router> during SSR/prerender.
const App = dynamic(() => import("@/App"), {
  ssr: false,
  loading: () => (
    <div className="flex h-screen w-full items-center justify-center bg-[#0d1512]">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-400/20 border-t-emerald-400" />
    </div>
  ),
});

export default function Page() {
  return <App />;
}

// Cache the user-agnostic SPA HTML shell at the CDN edge while revalidating browsers on deploy.
export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400");
  return { props: {} };
};
