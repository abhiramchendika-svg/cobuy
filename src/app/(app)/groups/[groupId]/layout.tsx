/** Reserves the left column that GroupNav occupies on large screens. */
export default function GroupLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-[60vh] lg:pl-64 print:pl-0">
      <div className="mx-auto max-w-4xl lg:mx-0">{children}</div>
    </div>
  );
}
