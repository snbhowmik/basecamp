import { requireViewer } from "@/lib/auth";
import { Shell } from "@/components/app/shell";
import { appsFor, basecampSections, shellUser } from "@/lib/nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  return <Shell app="BaseCamp" home="/home" sections={basecampSections(viewer)} apps={appsFor(viewer)} {...shellUser(viewer)}>{children}</Shell>;
}
