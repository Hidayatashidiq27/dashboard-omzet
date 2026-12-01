export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { e } = await searchParams;
  return (
    <div className="login">
      <form method="post" action="/api/login">
        <h1>Dashboard Omzet</h1>
        <p>Masukkan password dashboard.</p>
        <input type="password" name="password" autoComplete="current-password" required autoFocus aria-label="Password" />
        {e === "1" && <div className="err">Password salah.</div>}
        {e === "config" && <div className="err">DASHBOARD_PASSWORD belum diisi di Vercel.</div>}
        <button className="primary" type="submit">Masuk</button>
      </form>
    </div>
  );
}
