import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../hooks/useTheme';
import { signOut } from '../../api/auth';
import { redeemVoucher } from '../../api/vouchers';
import { isSuccess } from '../../lib/result';
import { humanizeError } from '../../lib/errors';
import { Button } from '../../components/forms/Button';
import { TextField } from '../../components/forms/TextField';

const themeOptions = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
] as const;

export function ProfilePage() {
  const { appUser, refreshAppUser } = useAuth();
  const { mode, setMode } = useTheme();
  const navigate = useNavigate();

  async function handleSignOut() {
    await signOut();
    navigate('/sign-in', { replace: true });
  }

  if (!appUser) return null;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-[23px] font-extrabold text-txt">Profile</h1>

      <div className="flex items-center gap-4 rounded-2xl border border-border bg-surf p-5 shadow-sm">
        {appUser.photo_url ? (
          <img src={appUser.photo_url} alt="" className="h-16 w-16 rounded-full object-cover" />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary-bg font-display text-[20px] font-bold text-primary">
            {appUser.name?.[0]?.toUpperCase() ?? '?'}
          </div>
        )}
        <div>
          <p className="font-display text-[18px] font-bold text-txt">{appUser.name ?? 'Student'}</p>
          <p className="font-body text-[13px] text-txt-2">{appUser.email}</p>
          <span className="mt-1 inline-block rounded-full bg-primary-bg px-2.5 py-0.5 font-body text-[11px] font-bold uppercase tracking-wide text-primary">
            {appUser.role_name ?? appUser.role}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="XP" value={appUser.xp_balance} />
        <Stat label="Lifetime XP" value={appUser.lifetime_xp} />
        <Stat label="Streak" value={`${appUser.streak_days}d`} />
        <Stat label="Premium" value={appUser.is_premium ? 'Yes' : 'No'} />
      </div>

      {!appUser.is_premium && <RedeemVoucherForm onRedeemed={refreshAppUser} />}

      <section className="rounded-2xl border border-border bg-surf p-5 shadow-sm">
        <h2 className="mb-3 font-display text-[15px] font-bold text-txt">Appearance</h2>
        <div className="flex gap-2">
          {themeOptions.map((option) => (
            <button
              key={option.value}
              onClick={() => setMode(option.value)}
              className={`rounded-xl px-4 py-2 font-body text-[13px] font-semibold transition-colors ${
                mode === option.value ? 'bg-primary text-white' : 'bg-surf-3 text-txt-2 hover:bg-border'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </section>

      <Button variant="outline" onClick={handleSignOut} className="self-start">
        Sign out
      </Button>
    </div>
  );
}

function RedeemVoucherForm({ onRedeemed }: { onRedeemed: () => void }) {
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'success'>('idle');
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus('loading');
    setMessage(null);
    const result = await redeemVoucher(code.trim());
    if (isSuccess(result) && result.value) {
      setStatus('success');
      setCode('');
      onRedeemed();
    } else if (isSuccess(result)) {
      setStatus('error');
      setMessage('That code is invalid or has already been used.');
    } else {
      setStatus('error');
      setMessage(humanizeError(result.cause ?? result.message));
    }
  }

  return (
    <section className="rounded-2xl border border-gold-bg bg-gold-bg/40 p-5">
      <h2 className="mb-1 font-display text-[15px] font-bold text-txt">Redeem a premium code</h2>
      <p className="mb-4 font-body text-[13px] text-txt-2">
        Have a voucher code from your school? Enter it here to unlock premium content.
      </p>
      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="flex-1">
          <TextField
            label="Voucher code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
        </div>
        <Button type="submit" disabled={status === 'loading'} className="self-end">
          {status === 'loading' ? 'Redeeming…' : 'Redeem'}
        </Button>
      </form>
      {message && (
        <p className={`mt-2 font-body text-[13px] ${status === 'error' ? 'text-red' : 'text-green'}`}>
          {message}
        </p>
      )}
      {status === 'success' && (
        <p className="mt-2 font-body text-[13px] text-green">Premium unlocked. Enjoy!</p>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-border bg-surf p-4 text-center shadow-sm">
      <p className="font-display text-[20px] font-extrabold text-txt">{value}</p>
      <p className="font-body text-[11.5px] font-medium text-muted">{label}</p>
    </div>
  );
}
