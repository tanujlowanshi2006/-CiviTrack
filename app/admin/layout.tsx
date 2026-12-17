import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";

export const metadata: Metadata = {
  title: {
    default: "BMC Municipal Admin Dashboard",
    template: "%s · BMC Admin · CiviTrack",
  },
  description:
    "Bhopal Municipal Corporation operations console to monitor analytics, assign departments, and resolve citizen complaints.",
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
