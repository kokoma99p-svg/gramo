import { Link } from 'react-router-dom';

export default function CategoryCard({ category }) {
  return (
    <Link className="category-card" to={`/configure/${category.id}`}>
      <span className="category-emoji">{category.emoji}</span>
      <span>
        <strong>{category.name}</strong>
        <small>{category.description}</small>
      </span>
      <span className="arrow">→</span>
    </Link>
  );
}
