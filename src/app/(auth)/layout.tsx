export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-primary p-12 text-on-primary lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="absolute inset-0 [background-image:repeating-linear-gradient(0deg,rgb(255_255_255/0.035)_0_1px,transparent_1px_2.75rem)] [mask-image:linear-gradient(to_bottom,black,transparent_55%)]" />
        <p className="relative font-heading text-xl font-bold text-card">BaseCamp</p>
        <div className="relative max-w-md">
          <h1 className="text-[2.25rem] text-card">Requests and approvals, on one desk.</h1>
          <p className="mt-3 text-lg">OD, permissions and records for SRM IST Tiruchirappalli. Every decision signed under a named role, every change on the record.</p>
        </div>
        <p className="relative text-sm">SRM Institute of Science and Technology, Tiruchirappalli</p>
      </aside>
      <main className="flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-[26rem]">
          <p className="mb-8 font-heading text-xl font-bold text-primary lg:hidden">BaseCamp</p>
          {children}
        </div>
      </main>
    </div>
  );
}
