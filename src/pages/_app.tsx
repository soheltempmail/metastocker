import type { AppProps } from "next/app";
import Head from "next/head";
import "../globals.css";

export default function MyApp({ Component, pageProps }: AppProps) {
  return (
    <>
      <Head>
        <title>Meta Stocker</title>
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="alternate icon" href="/favicon.png" type="image/png" />
        <link rel="apple-touch-icon" href="/icon.svg" />
      </Head>
      <Component {...pageProps} />
    </>
  );
}
