import Link from "next/link";

export default function NotFound() {
  return (
    <main className="wrap" style={{ padding: "80px 20px" }}>
      <h2>404</h2>
      <p className="muted" style={{ margin: "10px 0 20px" }}>Sahifa topilmadi · Page not found · Страница не найдена</p>
      <Link className="btn" href="/">←</Link>
    </main>
  );
}
