import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useGramo } from '../main.jsx';
import IngredientCard from '../components/IngredientCard.jsx';
import LiveSummary from '../components/LiveSummary.jsx';
import { calculateConfig, configToOrderItem, createInitialConfig, getCategoryIngredients, money, stepLabels } from '../lib/calc';

const stepTypes = [null, 'base', 'protein', 'topping', 'sauce', 'supplement', null];
const multiTypes = new Set(['protein', 'topping', 'supplement']);
const typeCopy = {
  base: ['Choose your base', 'The heart of your meal. One base is required.'],
  protein: ['Add proteins', 'Optional. Select one or more.'],
  topping: ['Extras and toppings', 'Vegetables, texture, freshness, and color.'],
  sauce: ['Choose a sauce', 'Optional. One sauce keeps the taste balanced.'],
  supplement: ['Supplements', 'Optional upgrades for extra pleasure.']
};

export default function ConfiguratorPage() {
  const { categoryId } = useParams();
  const navigate = useNavigate();
  const { data, setCart, promoCode } = useGramo();
  const category = data.categories.find((row) => row.id === categoryId);
  const [step, setStep] = useState(0);
  const [config, setConfig] = useState(() => ({ ...createInitialConfig(categoryId), promoCode }));
  const sizes = useMemo(() => data.sizes.filter((row) => row.category_id === categoryId && row.visible !== false), [data.sizes, categoryId]);
  const calculation = useMemo(() => calculateConfig(config, data), [config, data]);

  if (!category) {
    return (
      <section className="section container">
        <h1>Category not found</h1>
        <Link className="btn primary" to="/">Back home</Link>
      </section>
    );
  }

  function updateSelection(type, ingredient, nextGrams) {
    setConfig((current) => {
      const selections = { ...current.selections };
      const grams = nextGrams || ingredient.default_grams || 10;
      if (type === 'base') {
        selections.base = selections.base?.ingredientId === ingredient.id ? null : { ingredientId: ingredient.id, grams };
      } else if (type === 'sauce') {
        selections.sauce = selections.sauce?.ingredientId === ingredient.id ? null : { ingredientId: ingredient.id, grams };
      } else {
        const key = type === 'protein' ? 'proteins' : type === 'topping' ? 'toppings' : 'supplements';
        const exists = selections[key].some((row) => row.ingredientId === ingredient.id);
        selections[key] = exists ? selections[key].filter((row) => row.ingredientId !== ingredient.id) : [...selections[key], { ingredientId: ingredient.id, grams }];
      }
      return { ...current, selections };
    });
  }

  function updateGrams(type, ingredient, grams) {
    setConfig((current) => {
      const selections = { ...current.selections };
      if (type === 'base' && selections.base?.ingredientId === ingredient.id) selections.base = { ...selections.base, grams };
      if (type === 'sauce' && selections.sauce?.ingredientId === ingredient.id) selections.sauce = { ...selections.sauce, grams };
      if (multiTypes.has(type)) {
        const key = type === 'protein' ? 'proteins' : type === 'topping' ? 'toppings' : 'supplements';
        selections[key] = selections[key].map((row) => row.ingredientId === ingredient.id ? { ...row, grams } : row);
      }
      return { ...current, selections };
    });
  }

  function selectedFor(type, ingredient) {
    const selections = config.selections;
    if (type === 'base') return selections.base?.ingredientId === ingredient.id ? selections.base : null;
    if (type === 'sauce') return selections.sauce?.ingredientId === ingredient.id ? selections.sauce : null;
    const key = type === 'protein' ? 'proteins' : type === 'topping' ? 'toppings' : 'supplements';
    return selections[key].find((row) => row.ingredientId === ingredient.id) || null;
  }

  function canContinue() {
    if (step === 0) return Boolean(config.sizeId);
    if (step === 1) return Boolean(config.selections.base);
    return true;
  }

  function next() {
    if (step < 6) setStep((value) => value + 1);
  }

  function addToCart() {
    const orderItem = configToOrderItem(config, data);
    setCart((items) => [...items, orderItem]);
    navigate('/checkout');
  }

  const type = stepTypes[step];
  const ingredients = type ? getCategoryIngredients(data, categoryId, type) : [];
  const copy = type ? typeCopy[type] : [];

  return (
    <section className="section configurator-page">
      <div className="container config-header-panel">
        <Link className="back-link" to="/">← Home</Link>
        <div>
          <span className="eyebrow">{category.emoji} {category.name}</span>
          <h1>Customize every gram</h1>
        </div>
        <div className="config-total"><strong>{money(calculation.totalPrice)}</strong><span>{calculation.totalKcal} kcal</span></div>
      </div>

      <div className="container progress-card">
        <div className="step-track" style={{ '--progress': `${(step / (stepLabels.length - 1)) * 100}%` }}>
          {stepLabels.map((label, index) => <button key={label} className={index === step ? 'active' : index < step ? 'done' : ''} onClick={() => index <= step && setStep(index)} type="button">{label}</button>)}
        </div>
      </div>

      <div className="container configurator-layout">
        <div className="config-card">
          {step === 0 ? (
            <>
              <h2>Choose your size</h2>
              <p className="muted">Sizes are adapted to {category.name.toLowerCase()}.</p>
              <div className="size-grid">
                {sizes.map((size) => (
                  <button key={size.id} type="button" className={`size-card ${config.sizeId === size.id ? 'selected' : ''}`} onClick={() => setConfig((current) => ({ ...current, sizeId: size.id }))}>
                    <strong>{size.name}</strong>
                    <span>{size.weight_label}</span>
                    <b>{money(size.price)}</b>
                  </button>
                ))}
              </div>
            </>
          ) : null}

          {type ? (
            <>
              <h2>{copy[0]}</h2>
              <p className="muted">{copy[1]}</p>
              {ingredients.length ? (
                <div className="ingredient-list">
                  {ingredients.map((ingredient) => <IngredientCard key={ingredient.id} ingredient={ingredient} selected={selectedFor(type, ingredient)} onToggle={() => updateSelection(type, ingredient)} onGrams={(grams) => updateGrams(type, ingredient, grams)} />)}
                </div>
              ) : <div className="empty-state">No options for this step. Continue to the next one.</div>}
            </>
          ) : null}

          {step === 6 ? (
            <>
              <h2>Special instructions and recap</h2>
              <label className="field">
                <span>Notes</span>
                <textarea value={config.instructions} onChange={(event) => setConfig((current) => ({ ...current, instructions: event.target.value }))} placeholder="No onion, sauce on the side, less sugar..." rows="4" />
              </label>
              <label className="field">
                <span>Promo code</span>
                <input value={config.promoCode} onChange={(event) => setConfig((current) => ({ ...current, promoCode: event.target.value.toUpperCase() }))} placeholder="FRESH10" />
              </label>
              <div className="recap-list">
                {calculation.items.map(({ ingredient, grams, linePrice }) => <div key={ingredient.id}><span>{ingredient.emoji} {ingredient.name}</span><strong>{grams}g · {money(linePrice)}</strong></div>)}
                <div><span>Total calories</span><strong>{calculation.totalKcal} kcal</strong></div>
                <div><span>Total</span><strong>{money(calculation.totalPrice)}</strong></div>
              </div>
            </>
          ) : null}

          <div className="step-actions desktop-actions">
            {step > 0 ? <button className="btn secondary" type="button" onClick={() => setStep((value) => value - 1)}>Back</button> : <span />}
            {step < 6 ? <button className="btn primary" type="button" onClick={next} disabled={!canContinue()}>Next</button> : <button className="btn primary" type="button" onClick={addToCart} disabled={!canContinue()}>Add to order</button>}
          </div>
        </div>
        <LiveSummary calculation={calculation} />
      </div>

      <div className="mobile-action-bar">
        <div><strong>{money(calculation.totalPrice)}</strong><span>{calculation.totalKcal} kcal</span></div>
        <div className="mobile-actions-buttons">
          {step > 0 ? <button className="btn secondary small" type="button" onClick={() => setStep((value) => value - 1)}>Back</button> : null}
          {step < 6 ? <button className="btn primary small" type="button" onClick={next} disabled={!canContinue()}>Next</button> : <button className="btn primary small" type="button" onClick={addToCart} disabled={!canContinue()}>Order</button>}
        </div>
      </div>
    </section>
  );
}
