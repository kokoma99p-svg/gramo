import { Link, useParams } from 'react-router-dom';

export default function SuccessPage() {
  const { type, id } = useParams();
  const isOrder = type === 'order';
  return (
    <section className="section container success-page">
      <div className="success-card">
        <span className="success-icon">✓</span>
        <h1>{isOrder ? 'Order received' : 'Reservation requested'}</h1>
        <p>{isOrder ? 'Your GRAMO order was saved. You will receive an update soon.' : 'Your reservation request was saved. We will confirm it shortly.'}</p>
        <small>Reference: {id}</small>
        <div className="hero-actions center">
          <Link className="btn primary" to="/">Back home</Link>
          {isOrder ? <Link className="btn secondary" to="/#categories">Order again</Link> : <Link className="btn secondary" to="/reserve">New reservation</Link>}
        </div>
      </div>
    </section>
  );
}
