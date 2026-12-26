import AppLink from "@/components/ui/AppLink";
import { ChevronRight } from "lucide-react";
import { SITE_URL } from "@/lib/config/site";

export interface Crumb {
  label: string;
  href?: string;
}

interface BreadcrumbsProps {
  items: Crumb[];
}

/** Visible breadcrumb trail plus matching BreadcrumbList structured data. */
export default function Breadcrumbs({ items }: BreadcrumbsProps) {
  const trail: Crumb[] = [{ label: "Home", href: "/" }, ...items];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.label,
      ...(crumb.href ? { item: `${SITE_URL}${crumb.href === "/" ? "/" : crumb.href}` } : {}),
    })),
  };

  return (
    <>
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-400">
          {trail.map((crumb, index) => {
            const isLast = index === trail.length - 1;
            return (
              <li key={crumb.label} className="inline-flex items-center gap-1.5">
                {index > 0 && <ChevronRight className="w-3 h-3 text-slate-600" aria-hidden="true" />}
                {crumb.href && !isLast ? (
                  <AppLink to={crumb.href} className="hover:text-emerald-300 transition-colors">
                    {crumb.label}
                  </AppLink>
                ) : (
                  <span aria-current="page" className="text-emerald-400">
                    {crumb.label}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </>
  );
}
