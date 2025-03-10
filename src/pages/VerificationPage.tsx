import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Fingerprint, IdCard, Mail, Phone, ScanFace, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { UserDTO } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function VerificationPage() {
  const { user, setUser } = useAuth();
  const { showToast } = useToast();
  const [cnicNumber, setCnicNumber] = useState(user?.cnicNumber || '');
  const [busyStep, setBusyStep] = useState<string | null>(null);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-lg font-semibold text-stone-900">Sign in to verify your identity.</p>
        <Link
          to="/login?redirect=/verification"
          className="mt-4 inline-block rounded-xl bg-[#FF385C] px-6 py-2.5 text-sm font-semibold text-white"
        >
          Log in
        </Link>
      </div>
    );
  }

  const completeStep = async (step: 'email' | 'phone' | 'idCard' | 'biometric' | 'face') => {
    setBusyStep(step);
    try {
      const res = await apiRequest<{ user: UserDTO }>('/api/auth/verify-step', {
        method: 'POST',
        body: JSON.stringify({ step, cnicNumber: step === 'idCard' ? cnicNumber : undefined }),
      });
      setUser(res.user);
      showToast('Verification step completed!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Verification failed.', 'error');
    } finally {
      setBusyStep(null);
    }
  };

  const steps = [
    {
      key: 'email' as const,
      title: 'Email Verification',
      desc: `Confirm ownership of ${user.email}`,
      icon: Mail,
    },
    {
      key: 'phone' as const,
      title: 'Mobile OTP Verification',
      desc: `Verify Pakistani mobile number ${user.phone}`,
      icon: Phone,
    },
    {
      key: 'idCard' as const,
      title: 'CNIC / Government ID',
      desc: 'Validate 13-digit NADRA CNIC (e.g., 35202-1234567-1)',
      icon: IdCard,
    },
    {
      key: 'biometric' as const,
      title: 'Biometric Check',
      desc: 'Enhanced device biometric attestation for high-value rentals',
      icon: Fingerprint,
    },
    {
      key: 'face' as const,
      title: 'Facial Liveness Check',
      desc: 'Match live portrait against government ID for full Verified badge',
      icon: ScanFace,
    },
  ];

  const completedCount = Object.values(user.verificationSteps).filter(Boolean).length;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900">Identity Verification Center</h1>
          <p className="mt-1 text-sm text-stone-600">
            Completed {completedCount} of 5 layers · Status:{' '}
            <span className="font-semibold uppercase text-emerald-700">
              {user.verificationStatus.replace('_', ' ')}
            </span>
          </p>
        </div>
        {user.verificationStatus === 'verified' && (
          <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2 text-xs font-bold text-emerald-700">
            <ShieldCheck className="h-4 w-4" />
            Verified Customer Badge Active
          </div>
        )}
      </div>

      <div className="space-y-4">
        {steps.map(({ key, title, desc, icon: Icon }) => {
          const done = user.verificationSteps[key];
          return (
            <div
              key={key}
              className="rounded-2xl border border-stone-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-4">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl shrink-0 ${
                    done ? 'bg-emerald-50 text-emerald-600' : 'bg-stone-100 text-stone-600'
                  }`}
                >
                  {done ? <CheckCircle2 className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                </div>
                <div>
                  <h2 className="text-sm font-bold text-stone-900">{title}</h2>
                  <p className="text-xs text-stone-600 mt-0.5">{desc}</p>
                  {key === 'idCard' && !done && (
                    <input
                      type="text"
                      value={cnicNumber}
                      onChange={(e) => setCnicNumber(e.target.value)}
                      placeholder="35202-1234567-1"
                      aria-label="CNIC number"
                      className="mt-2.5 w-56 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-mono"
                    />
                  )}
                </div>
              </div>

              {done ? (
                <span className="text-xs font-bold text-emerald-700 uppercase">Verified</span>
              ) : (
                <button
                  type="button"
                  disabled={busyStep === key}
                  onClick={() => completeStep(key)}
                  className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50 shrink-0"
                >
                  {busyStep === key ? 'Verifying...' : 'Verify Now'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
