import { useEffect, useState } from "react";
import { Link, Route, Routes, useNavigate } from "react-router";
import type { User } from "../../shared/types.ts";
import { api, ApiError, messageOf } from "./api.ts";
import { Avatar } from "./Avatar.tsx";
import { DocumentPage } from "./DocumentPage.tsx";
import { HomePage } from "./HomePage.tsx";
import { SignInPage } from "./SignInPage.tsx";

type Session = { state: "loading" } | { state: "failed"; message: string } | { state: "ready"; user: User | null };

export function App() {
  const [session, setSession] = useState<Session>({ state: "loading" });
  const navigate = useNavigate();

  useEffect(() => {
    api.session().then(
      (user) => setSession({ state: "ready", user }),
      (error) => {
        if (error instanceof ApiError && error.status === 401) setSession({ state: "ready", user: null });
        else setSession({ state: "failed", message: messageOf(error) });
      },
    );
  }, []);

  if (session.state === "loading") return <p className="page-note">Loading…</p>;
  if (session.state === "failed") {
    return (
      <div className="page-note">
        <p>{session.message}</p>
        <button type="button" onClick={() => location.reload()}>Try again</button>
      </div>
    );
  }
  // Signing in keeps the URL, so a shared link still opens its document afterwards.
  if (!session.user) return <SignInPage onSignIn={(user) => setSession({ state: "ready", user })} />;

  const { user } = session;
  const signOut = async () => {
    await api.signOut().catch(() => undefined);
    setSession({ state: "ready", user: null });
    navigate("/");
  };

  return (
    <>
      <header className="app-bar">
        <Link to="/" className="brand">Ajaia Docs</Link>
        <div className="app-bar-user">
          <Avatar user={user} />
          <span className="app-bar-name">{user.name}</span>
          <button type="button" className="quiet" onClick={signOut}>Sign out</button>
        </div>
      </header>
      <Routes>
        <Route path="/" element={<HomePage user={user} />} />
        <Route path="/d/:id" element={<DocumentPage user={user} />} />
        <Route path="*" element={<p className="page-note">That page doesn't exist. <Link to="/">Go to your documents</Link></p>} />
      </Routes>
    </>
  );
}
