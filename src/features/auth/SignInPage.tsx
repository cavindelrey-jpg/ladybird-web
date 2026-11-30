import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { signIn } from '../../api/auth';
import { isFailure } from '../../lib/result';
import { humanizeError } from '../../lib/errors';
import { TextField } from '../../components/forms/TextField';
import { Button } from '../../components/forms/Button';

export function SignInPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const result = await signIn(email, password);
    setLoading(false);
    if (isFailure(result)) {
      setError(humanizeError(result.cause ?? result.message));
      return;
    }
    const from = (location.state as { from?: Location })?.from?.pathname ?? '/';
    navigate(from, { replace: true });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy px-4">
      <div className="w-full max-w-sm rounded-2xl bg-surf p-8 shadow-lg">
        <img src="/academia_logo.png" alt="Academia" className="mx-auto mb-4 h-14 w-14 rounded-xl object-cover" />
        <h1 className="mb-6 text-center font-display text-[23px] font-extrabold text-txt">
          Welcome back
        </h1>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <TextField
            label="Password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && <p className="font-body text-[13px] text-red">{error}</p>}
          <Button type="submit" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
        <p className="mt-5 text-center font-body text-[13px] text-txt-2">
          New to Academia?{' '}
          <Link to="/sign-up" className="font-semibold text-primary">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
