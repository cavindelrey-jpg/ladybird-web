// Tailwind's compiler only picks up complete, literal class strings — a
// template literal like `bg-${fg}` never generates. Every combination
// used here is spelled out in full for that reason.

const colorSwatches = [
  { name: 'primary', bg: 'bg-primary', bgSoft: 'bg-primary-bg' },
  { name: 'navy', bg: 'bg-navy', bgSoft: 'bg-navy-2' },
  { name: 'gold', bg: 'bg-gold', bgSoft: 'bg-gold-bg' },
  { name: 'green', bg: 'bg-green', bgSoft: 'bg-green-bg' },
  { name: 'red', bg: 'bg-red', bgSoft: 'bg-red-bg' },
  { name: 'orange', bg: 'bg-orange', bgSoft: 'bg-orange-bg' },
  { name: 'blue', bg: 'bg-blue', bgSoft: 'bg-blue-bg' },
  { name: 'purple', bg: 'bg-purple', bgSoft: 'bg-purple-bg' },
];

const typeScale = [
  { label: 'Display', className: 'font-display text-[30px] font-extrabold tracking-tight' },
  { label: 'H1', className: 'font-display text-[23px] font-extrabold tracking-tight' },
  { label: 'H2', className: 'font-display text-[18px] font-bold' },
  { label: 'Title', className: 'font-display text-[15px] font-bold' },
  { label: 'Subtitle', className: 'font-body text-[13px] font-semibold text-txt-2' },
  { label: 'Body', className: 'font-body text-[15px] leading-[1.65]' },
  { label: 'Caption', className: 'font-body text-[11.5px] font-medium text-muted' },
];

const radiiSwatches = [
  { label: 'xs', className: 'rounded-xs' },
  { label: 'sm', className: 'rounded-sm' },
  { label: 'md', className: 'rounded-md' },
  { label: 'lg', className: 'rounded-lg' },
  { label: 'xl', className: 'rounded-xl' },
  { label: '2xl', className: 'rounded-2xl' },
];

export function StyleGuidePage() {
  return (
    <div className="flex flex-col gap-10 p-8">
      <section>
        <h2 className="mb-4 font-display text-[18px] font-bold text-txt">Colors</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {colorSwatches.map((swatch) => (
            <div key={swatch.name} className="overflow-hidden rounded-2xl border border-border">
              <div className={`h-16 ${swatch.bg}`} />
              <div className={`h-10 ${swatch.bgSoft}`} />
              <p className="p-2 font-body text-[11px] text-txt-2">{swatch.name}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-4 font-display text-[18px] font-bold text-txt">Type scale</h2>
        <div className="flex flex-col gap-3">
          {typeScale.map((t) => (
            <p key={t.label} className={t.className}>
              {t.label} — Academia
            </p>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-4 font-display text-[18px] font-bold text-txt">Elevation</h2>
        <div className="flex gap-4">
          <div className="h-20 w-20 rounded-md bg-surf shadow-sm" />
          <div className="h-20 w-20 rounded-lg bg-surf shadow-md" />
          <div className="h-20 w-20 rounded-xl bg-surf shadow-lg" />
        </div>
      </section>

      <section>
        <h2 className="mb-4 font-display text-[18px] font-bold text-txt">Radius scale</h2>
        <div className="flex flex-wrap gap-4">
          {radiiSwatches.map((r) => (
            <div
              key={r.label}
              className={`flex h-16 w-16 items-center justify-center bg-surf-3 font-body text-[11px] ${r.className}`}
            >
              {r.label}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
