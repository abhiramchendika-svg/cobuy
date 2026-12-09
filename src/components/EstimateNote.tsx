/** The contextual "this is not a lender decision" note, shown wherever scenario figures appear. */
export function EstimateNote() {
  return (
    <div className="rounded-[var(--radius-control)] border border-warn-ink/30 bg-warn-tint px-4 py-3 text-sm leading-6 text-warn-ink">
      <p className="font-semibold">Illustration only</p>
      <p>
        These figures come from the numbers your group typed in. They are not a loan offer, a lender decision, a legal
        opinion or a property valuation. Combined incomes do not automatically mean a bigger loan: only a lender can say
        what you may borrow, and who may apply together.
      </p>
    </div>
  );
}
