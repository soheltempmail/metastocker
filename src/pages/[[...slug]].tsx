import dynamic from "next/dynamic";

// The app is a react-router SPA. Rendering it only on the client avoids
// useNavigate/Link being evaluated without a <Router> during SSR/prerender.
const App = dynamic(() => import("@/App"), {
  ssr: false,
  loading: () => (
    <div className="flex h-screen w-full items-center justify-center bg-[#09110d]">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-400/20 border-t-emerald-400" />
    </div>
  ),
});

export default function Page() {
  return <App />;
}

// Force on-demand rendering so Next.js never statically PRERENDERS the SPA.
export async function getServerSideProps() {
  return { props: {} };
}
