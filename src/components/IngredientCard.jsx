import { clamp, money } from '../lib/calc';

export default function IngredientCard({ ingredient, selected, onToggle, onGrams }) {
  const grams = selected?.grams || ingredient.default_grams || 10;
  const min = Number(ingredient.min_grams || 10);
  const max = Number(ingredient.max_grams || 300);
  const setGrams = (value) => onGrams(clamp(value, min, max));
  return (
    <article className={`ingredient-card ${selected ? 'selected' : ''}`}>
      <button type="button" className="ingredient-main" onClick={onToggle}>
        <span className="ingredient-emoji">{ingredient.emoji}</span>
        <span>
          <strong>{ingredient.name}</strong>
          <small>{money(Number(ingredient.price_per_gram || 0) * 100)} / 100g · {Number(ingredient.kcal_per_gram || 0).toFixed(2)} kcal/g</small>
        </span>
        <b className="select-dot">{selected ? '✓' : '+'}</b>
      </button>
      {selected ? (
        <div className="gram-control">
          <button type="button" onClick={() => setGrams(grams - 5)}>-</button>
          <input type="range" min={min} max={max} step="5" value={grams} onChange={(event) => setGrams(event.target.value)} aria-label={`${ingredient.name} grams`} />
          <button type="button" onClick={() => setGrams(grams + 5)}>+</button>
          <strong>{grams}g</strong>
          <small>{money(Number(ingredient.price_per_gram || 0) * grams)} · {Math.round(Number(ingredient.kcal_per_gram || 0) * grams)} kcal</small>
        </div>
      ) : null}
    </article>
  );
}
