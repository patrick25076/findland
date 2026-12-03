export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 bg-zinc-100 text-zinc-900">
      <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-6 text-lg">{children}</main>
    </div>
  );
}
