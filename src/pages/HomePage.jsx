import { Link } from 'react-router-dom';
import { useGramo } from '../main.jsx';
import CategoryCard from '../components/CategoryCard.jsx';
import OfferCard from '../components/OfferCard.jsx';

export default function HomePage() {
  const { data, loading } = useGramo();
  const settings = data.settings;
  const categories = (data.categories || []).filter((row) => row.visible !== false);
  const offers = (data.offers || []).filter((row) => row.visible !== false && row.active !== false);

  return (
    <div className="page home-page">
      {settings.show_hero !== false ? (
        <section className="hero section">
          <div className="container hero-grid">
            <div className="hero-copy">
              <span className="eyebrow">Fresh · Custom · Precise</span>
              <h1>{settings.hero_title}</h1>
              <p>{settings.hero_subtitle}</p>
              <div className="hero-actions">
                <a href="#categories" className="btn primary">{settings.main_cta_text || 'Start your order'}</a>
                {settings.show_reservation !== false ? <Link to="/reserve" className="btn secondary">{settings.secondary_cta_text || 'Reserve a table'}</Link> : null}
              </div>
              {loading ? <small className="muted">Loading live settings...</small> : null}
            </div>
            <div className="hero-card" aria-label="Live order preview">
              <div className="phone-preview">
                <div className="preview-top"><span>🥗 Custom salad</span><strong>68 MAD</strong></div>
                <div className="preview-line"><span>Quinoa</span><b>110g</b></div>
                <div className="preview-line"><span>Chicken</span><b>90g</b></div>
                <div className="preview-line"><span>Avocado</span><b>45g</b></div>
                <div className="preview-total"><span>Live calories</span><strong>512 kcal</strong></div>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {settings.show_offers !== false && offers.length ? (
        <section className="section" id="offers">
          <div className="container section-head">
            <span className="eyebrow">Today only</span>
            <h2>Offers that make your order lighter</h2>
          </div>
          <div className="container offers-grid">
            {offers.map((offer) => <OfferCard key={offer.id} offer={offer} />)}
          </div>
        </section>
      ) : null}

      {settings.show_categories !== false ? (
        <section className="section" id="categories">
          <div className="container section-head">
            <span className="eyebrow">Choose your base</span>
            <h2>Build by category</h2>
            <p>{settings.homepage_intro_text}</p>
          </div>
          <div className="container category-grid">
            {categories.map((category) => <CategoryCard key={category.id} category={category} />)}
          </div>
        </section>
      ) : null}

      {settings.show_info_strip !== false ? (
        <section className="section slim-section">
          <div className="container info-strip">
            <span>🌱 Fresh ingredients</span>
            <span>⚖️ Gram precision</span>
            <span>⚡ {settings.estimated_preparation_time || '10–15 min'}</span>
            <span>📍 {settings.service_area_text}</span>
          </div>
        </section>
      ) : null}

      {settings.show_reservation !== false && settings.reservations_enabled !== false ? (
        <section className="section reservation-cta">
          <div className="container split-card">
            <div>
              <span className="eyebrow">Planning a visit?</span>
              <h2>Reserve a table in seconds</h2>
              <p>Pick a date, time, guests, and we will confirm your request.</p>
            </div>
            <Link className="btn primary" to="/reserve">Reserve now</Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}
