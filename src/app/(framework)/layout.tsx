import { requireViewer } from "@/lib/auth";
import { Shell } from "@/components/app/shell";
import { Lost } from "@/components/app/lost";
import { appsFor, basecampSections, frameworkSections, shellUser } from "@/lib/nav";

// Framework: users, roles, structure, mail and settings. Separate from the BaseCamp app itself.
export default async function FrameworkLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  const sections = frameworkSections(viewer);
  // nothing in Framework is open to them: say so inside BaseCamp instead of showing an empty Framework
  if (!sections.length)
    return <Shell app="BaseCamp" home="/home" sections={basecampSections(viewer)} apps={appsFor(viewer)} {...shellUser(viewer)}><Lost kind="denied" what="Framework, where accounts, roles and settings are kept" /></Shell>;
  return <Shell app="Framework" home={sections[0].items[0].href} sections={sections} apps={appsFor(viewer)} {...shellUser(viewer)}>{children}</Shell>;
}
