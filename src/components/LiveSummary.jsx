import { kcal, money } from '../lib/calc';

export default function LiveSummary({ calculation, title = 'Your order' }) {
  return (
    <aside className="live-summary" aria-label="Live order summary">
      <div className="summary-head">
        <span>{title}</span>
        <strong>{money(calculation.totalPrice)}</strong>
      </div>
      <div className="summary-metrics">
        <span>{kcal(calculation.totalKcal)}</span>
        <span>{calculation.items.length} ingredients</span>
      </div>
      {calculation.size ? <div className="summary-row"><span>Size</span><strong>{calculation.size.name}</strong></div> : null}
      {calculation.items.map(({ ingredient, grams, linePrice }) => (
        <div className="summary-row" key={`${ingredient.id}-${grams}`}>
          <span>{ingredient.emoji} {ingredient.name}</span>
          <strong>{grams}g · {money(linePrice)}</strong>
        </div>
      ))}
      {calculation.discount ? <div className="summary-row good"><span>Discount</span><strong>-{money(calculation.discount)}</strong></div> : null}
    </aside>
  );
}
