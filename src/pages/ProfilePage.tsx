import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { apiRequest, setAuthToken } from '../api/client';
import { PAKISTAN_CITIES } from '../../shared/categories';
import type { UserDTO } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const { showToast } = useToast();

  const [firstName, setFirstName] = useState(user?.firstName || '');
  const [lastName, setLastName] = useState(user?.lastName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [city, setCity] = useState(user?.city || 'Lahore');
  const [bio, setBio] = useState(user?.bio || '');
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFirstName(user.firstName || '');
    setLastName(user.lastName || '');
    setPhone(user.phone || '');
    setCity(user.city || 'Lahore');
    setBio(user.bio || '');
  }, [user?.id]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-lg font-semibold text-stone-900">Sign in to view your profile.</p>
        <Link
          to="/login?redirect=/profile"
          className="mt-4 inline-block rounded-xl bg-[#FF385C] px-6 py-2.5 text-sm font-semibold text-white"
        >
          Log in
        </Link>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ user: UserDTO }>('/api/v1/profile', {
        method: 'PUT',
        body: JSON.stringify({ firstName, lastName, phone, city, bio }),
      });
      setUser(res.user);
      showToast('Profile details saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangingPwd(true);
    try {
      const res = await apiRequest<{ accessToken?: string; token?: string }>(
        '/api/v1/profile/password',
        {
          method: 'PUT',
          body: JSON.stringify({ currentPassword, newPassword }),
        }
      );
      if (res.accessToken || res.token) {
        setAuthToken(res.accessToken || res.token || null);
      }
      setCurrentPassword('');
      setNewPassword('');
      showToast('Password updated and other sessions revoked.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update password.', 'error');
    } finally {
      setChangingPwd(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-stone-900 text-xl font-bold text-white">
            {user.firstName[0]}
            {user.lastName[0]}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold text-stone-900">
                {user.firstName} {user.lastName}
              </h1>
              {user.verificationStatus === 'verified' && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="h-4 w-4" />
                  Verified
                </span>
              )}
            </div>
            <p className="text-sm text-stone-500">
              {user.email} · {user.role.replace('_', ' ')} · {user.accountType.toUpperCase()} Plan
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/verification"
            className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
          >
            Verification Center
          </Link>
          <Link
            to="/subscription"
            className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800"
          >
            <Sparkles className="h-3.5 w-3.5 text-rose-400" />
            Manage Membership
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 rounded-2xl border border-stone-200 bg-white p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-stone-900">Personal Information</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pf-first" className="block text-xs font-semibold text-stone-700 mb-1">
                First Name
              </label>
              <input
                id="pf-first"
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="pf-last" className="block text-xs font-semibold text-stone-700 mb-1">
                Last Name
              </label>
              <input
                id="pf-last"
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pf-phone" className="block text-xs font-semibold text-stone-700 mb-1">
                Phone Number
              </label>
              <input
                id="pf-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="pf-city" className="block text-xs font-semibold text-stone-700 mb-1">
                City
              </label>
              <select
                id="pf-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              >
                {PAKISTAN_CITIES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="pf-bio" className="block text-xs font-semibold text-stone-700 mb-1">
              Bio
            </label>
            <textarea
              id="pf-bio"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-xl border border-stone-300 p-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#FF385C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E31C5F] disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>

        <form
          onSubmit={handleChangePassword}
          className="lg:col-span-5 rounded-2xl border border-stone-200 bg-white p-6 space-y-4 h-fit"
        >
          <h2 className="text-base font-bold text-stone-900">Security & Password</h2>
          <div>
            <label htmlFor="pwd-curr" className="block text-xs font-semibold text-stone-700 mb-1">
              Current Password
            </label>
            <input
              id="pwd-curr"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="pwd-new" className="block text-xs font-semibold text-stone-700 mb-1">
              New Password (8+ characters)
            </label>
            <input
              id="pwd-new"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={changingPwd}
            className="w-full rounded-xl bg-stone-900 py-2.5 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
          >
            {changingPwd ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
}
