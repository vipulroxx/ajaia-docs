import { useEffect, useState } from "react";
import type { User } from "../../shared/types.ts";
import { api, messageOf } from "./api.ts";
import { Avatar } from "./Avatar.tsx";

export function SignInPage({ onSignIn }: { onSignIn: (user: User) => void }) {
  const [users, setUsers] = useState<User[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.users().then(setUsers, (cause) => setError(messageOf(cause)));
  }, []);

  const signIn = (id: string) => api.signIn(id).then(onSignIn, (cause) => setError(messageOf(cause)));

  return (
    <main className="sign-in">
      <h1>Ajaia Docs</h1>
      <p>Pick a demo account. Open a second one in a private window to try sharing.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="account-list">
        {users?.map((user) => (
          <li key={user.id}>
            <button type="button" onClick={() => signIn(user.id)}>
              <Avatar user={user} />
              <span>
                <strong>{user.name}</strong>
                <span className="muted">{user.email}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
