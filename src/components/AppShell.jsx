import { Outlet, Link, useLocation } from 'react-router-dom';
import { useGramo } from '../main.jsx';

function Header() {
  const { data, cart } = useGramo();
  const settings = data.settings;
  const location = useLocation();
  const cartCount = cart.reduce((sum, item) => sum + Number(item.quantity || 1), 0);
  return (
    <header className="site-header">
      {settings.announcement_visible && settings.announcement_text ? <div className="announcement">{settings.announcement_text}</div> : null}
      <div className="container header-row">
        <Link to="/" className="brand" aria-label="GRAMO home">
          <span className="brand-mark">{settings.logo_text || 'GRAMO'}</span>
          <span className="brand-tagline">{settings.slogan || 'personalize every gram'}</span>
        </Link>
        <nav className="desktop-nav" aria-label="Main navigation">
          <Link className={location.pathname === '/' ? 'active' : ''} to="/">Home</Link>
          <Link to="/#offers">Offers</Link>
          <Link to="/reserve">Reserve</Link>
          <Link className="cart-pill" to="/checkout">Cart {cartCount ? <b>{cartCount}</b> : null}</Link>
        </nav>
      </div>
    </header>
  );
}

function MobileNav() {
  const { cart } = useGramo();
  const cartCount = cart.reduce((sum, item) => sum + Number(item.quantity || 1), 0);
  return (
    <nav className="mobile-nav" aria-label="Mobile navigation">
      <Link to="/">Home</Link>
      <a href="/#categories">Order</a>
      <Link to="/reserve">Reserve</Link>
      <Link to="/checkout">Cart{cartCount ? ` (${cartCount})` : ''}</Link>
    </nav>
  );
}

function Footer() {
  const { data } = useGramo();
  const settings = data.settings;
  if (settings.show_footer === false) return null;
  return (
    <footer className="footer">
      <div className="container footer-grid">
        <div>
          <div className="brand-mark">{settings.logo_text || 'GRAMO'}</div>
          <p>{settings.footer_text}</p>
        </div>
        <div>
          <strong>Visit us</strong>
          <p>{settings.address}</p>
          <p>{settings.opening_hours}</p>
        </div>
        <div>
          <strong>Contact</strong>
          <p>{settings.phone}</p>
          <p>{settings.email}</p>
        </div>
      </div>
      <div className="container footer-bottom">{settings.copyright_text}</div>
    </footer>
  );
}

export default function AppShell() {
  return (
    <>
      <Header />
      <main>
        <Outlet />
      </main>
      <Footer />
      <MobileNav />
    </>
  );
}
