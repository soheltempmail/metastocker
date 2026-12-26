import type { AnchorHTMLAttributes, ReactNode } from "react";
import NextLink from "next/link";
import { Link as RouterLink, useInRouterContext } from "react-router-dom";

interface AppLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  to: string;
  children: ReactNode;
}

/**
 * Renders a react-router Link inside the SPA and a Next.js Link on static/SSR pages
 * (such as the static SEO home page) where no Router context exists.
 */
export default function AppLink({ to, children, ...rest }: AppLinkProps) {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return (
      <RouterLink to={to} {...rest}>
        {children}
      </RouterLink>
    );
  }
  return (
    <NextLink href={to} {...rest}>
      {children}
    </NextLink>
  );
}
