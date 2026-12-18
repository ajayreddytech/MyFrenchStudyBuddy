import { useState } from 'react';
import { useAuth } from '../auth';
import { firebaseEnabled } from '../firebase';

export function SignIn() {
  const { signIn } = useAuth();
  const [error, setError] = useState('');

  return (
    <div className="signin">
      <div className="signin-card">
        <div className="logo">🇫🇷</div>
        <h1>ALF-1 French Cards</h1>
        <p className="muted">Learn your lessons card by card. Your progress is saved to your account.</p>
        <button
          className="btn primary wide"
          disabled={!firebaseEnabled}
          onClick={() => signIn().catch(e => setError(e.message))}
        >
          Continue with Google
        </button>
        {!firebaseEnabled && <p className="warn">Firebase keys are not set yet. Add them to web/.env.local (see README).</p>}
        {error && <p className="warn">{error}</p>}
      </div>
    </div>
  );
}
