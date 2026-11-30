import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signUp } from '../../api/auth';
import { isFailure } from '../../lib/result';
import { humanizeError } from '../../lib/errors';
import { TextField } from '../../components/forms/TextField';
import { Button } from '../../components/forms/Button';

export function SignUpPage() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const result = await signUp(email, password, name);
    setLoading(false);
    if (isFailure(result)) {
      setError(humanizeError(result.cause ?? result.message));
      return;
    }
    navigate('/', { replace: true });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy px-4">
      <div className="w-full max-w-sm rounded-2xl bg-surf p-8 shadow-lg">
        <img src="/academia_logo.png" alt="Academia" className="mx-auto mb-4 h-14 w-14 rounded-xl object-cover" />
        <h1 className="mb-6 text-center font-display text-[23px] font-extrabold text-txt">
          Create your account
        </h1>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <TextField label="Full name" required value={name} onChange={(e) => setName(e.target.value)} />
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
            autoComplete="new-password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && <p className="font-body text-[13px] text-red">{error}</p>}
          <Button type="submit" disabled={loading}>
            {loading ? 'Creating account…' : 'Create account'}
          </Button>
        </form>
        <p className="mt-5 text-center font-body text-[13px] text-txt-2">
          Already have an account?{' '}
          <Link to="/sign-in" className="font-semibold text-primary">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
