import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function Well({ children, className = "", as: Tag = "section", ...rest }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" | "aside" } & Omit<ComponentProps<"section">, "className" | "children" | "ref">) {
  return (
    <Tag className={`well ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

export function SectionTitle({ children, note, as: Tag = "h2" }: { children: ReactNode; note?: ReactNode; as?: "h1" | "h2" | "h3" }) {
  return (
    <Tag className={`${Tag === "h1" ? "text-[29px] leading-tight" : "text-[21px]"} mb-3.5`}>
      {children}
      {note && <small className="ml-2 font-text text-[13px] text-ink-3 [text-shadow:none]">{note}</small>}
    </Tag>
  );
}

/** The one page heading: title, a lead paragraph, optional extras under the lead, and actions to the right. */
export function PageHeader({ title, lead, actions, children }: { title: string; lead?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-[72ch]">
        <h1 className="text-[34px] leading-[1.1]">{title}</h1>
        {lead && <p className="mt-1.5 mb-0 text-[15px] text-ink-2">{lead}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function ButtonLink({ href, children, variant = "line", className = "", ...rest }: { href: string; children: ReactNode; variant?: "plate" | "line"; className?: string } & Omit<ComponentProps<typeof Link>, "href" | "className">) {
  return (
    <Link href={href} className={`btn btn-${variant} ${className}`} {...rest}>
      {children}
    </Link>
  );
}

export function EmptyState({ title, body, action, className = "" }: { title: string; body: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={`well flex flex-col items-start gap-2 py-8 ${className}`}>
      <h2 className="text-[21px]">{title}</h2>
      <p className="m-0 max-w-[60ch] text-ink-2">{body}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Small label for values that come from sample rules. */
export function SampleNote({ children = "Sample criteria" }: { children?: ReactNode }) {
  return <span className="rounded-[3px] px-1.5 py-0.5 text-[12px] whitespace-nowrap text-ink-3 shadow-[inset_0_0_0_1px_rgba(206,216,211,0.3)]">{children}</span>;
}
