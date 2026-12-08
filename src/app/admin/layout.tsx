import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { template: "%s · Staff · Name Standard", default: "Staff · Name Standard" },
  robots: { index: false, follow: false },
};

/** Every staff admin page: kept out of search results and outside the public shell (no cabinet nav, tray or footer). */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return children;
}
