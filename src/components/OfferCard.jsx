import { useGramo } from '../main.jsx';

export default function OfferCard({ offer }) {
  const { setPromoCode } = useGramo();
  const label = offer.discount_type === 'fixed' ? `${Math.round(offer.discount_value)} MAD off` : `${Math.round(offer.discount_value)}% off`;
  return (
    <article className="offer-card">
      <div className="offer-top">
        <span className="badge">{label}</span>
        {offer.code ? <code>{offer.code}</code> : null}
      </div>
      <h3>{offer.title}</h3>
      <p>{offer.description}</p>
      {offer.minimum_order ? <small>Minimum order: {Math.round(offer.minimum_order)} MAD</small> : null}
      {offer.code ? <button className="btn ghost" type="button" onClick={() => setPromoCode(offer.code)}>Apply code</button> : null}
    </article>
  );
}
