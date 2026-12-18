/** Static picture of the product for the home page. Figures are an example, labelled as such. */
export function ProductPreview() {
  return (
    <figure className="relative mx-auto w-full max-w-lg" aria-labelledby="preview-caption">
      <div className="absolute -inset-6 rounded-[2rem] bg-brand/30 blur-3xl" aria-hidden="true" />
      <div className="relative rounded-3xl border border-night-line bg-night-2/90 p-4 shadow-2xl backdrop-blur sm:p-5">
        <div className="flex items-center justify-between gap-3 border-b border-night-line pb-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-night-muted">Group · 3 members</p>
            <p className="truncate font-semibold text-white">Kondapur 3BHK</p>
          </div>
          <div className="flex -space-x-2" aria-hidden="true">
            {[
              ["A", "bg-indigo-400"],
              ["R", "bg-emerald-400"],
              ["M", "bg-amber-300"],
            ].map(([l, c]) => (
              <span key={l} className={`grid size-8 place-items-center rounded-full border-2 border-night-2 text-xs font-bold text-night ${c}`}>
                {l}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-4 rounded-2xl bg-paper p-4 text-ink sm:p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Scenario A · 20 years</p>
            <span className="rounded-full bg-brand-tint px-2.5 py-0.5 text-xs font-semibold text-brand-ink">Illustration</span>
          </div>
          <dl className="tabular mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-canvas p-3">
              <dt className="text-xs text-ink-muted">Price</dt>
              <dd className="mt-0.5 text-lg font-bold">₹1.20 Cr</dd>
            </div>
            <div className="rounded-xl bg-canvas p-3">
              <dt className="text-xs text-ink-muted">Down payment</dt>
              <dd className="mt-0.5 text-lg font-bold">₹24.0 L</dd>
            </div>
            <div className="rounded-xl bg-canvas p-3">
              <dt className="text-xs text-ink-muted">Loan at 8.5%</dt>
              <dd className="mt-0.5 text-lg font-bold">₹96.0 L</dd>
            </div>
            <div className="rounded-xl bg-brand p-3 text-white">
              <dt className="text-xs text-white/85">Illustrative EMI</dt>
              <dd className="mt-0.5 text-lg font-bold">₹83,311</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-ink-muted">EMI = P × r × (1+r)ⁿ ÷ ((1+r)ⁿ − 1), shown on every scenario.</p>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-night-line bg-night p-4">
            <p className="text-xs font-medium text-night-muted">Deed shares</p>
            <div className="mt-2 flex h-2.5 overflow-hidden rounded-full" aria-hidden="true">
              <span className="w-2/5 bg-indigo-400" />
              <span className="w-[35%] bg-emerald-400" />
              <span className="w-1/4 bg-amber-300" />
            </div>
            <p className="tabular mt-2 text-sm font-semibold text-white">40 · 35 · 25</p>
            <p className="text-xs text-mint">Confirmed by 3 of 3</p>
          </div>
          <div className="rounded-2xl border border-night-line bg-night p-4">
            <p className="text-xs font-medium text-night-muted">Checklist</p>
            <p className="tabular mt-1 text-2xl font-bold text-white">
              5<span className="text-base text-night-muted"> of 8 settled</span>
            </p>
            <p className="mt-1 text-xs text-night-muted">Next: how costs will be split</p>
          </div>
        </div>
      </div>
      <figcaption id="preview-caption" className="mt-4 text-center text-xs text-night-muted">
        Example group with made-up figures.
      </figcaption>
    </figure>
  );
}
