import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, PhoneCall, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { EmergencyContactDTO } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function EmergencyContactsPage() {
  const { user } = useAuth();
  const { showToast, confirmAction } = useToast();
  const [contacts, setContacts] = useState<EmergencyContactDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('Family');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Lahore');
  const [isPrimary, setIsPrimary] = useState(false);

  const loadContacts = () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    apiRequest<{ contacts: EmergencyContactDTO[] }>('/api/v1/emergency-contacts')
      .then((res) => setContacts(res.contacts))
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load emergency contacts.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadContacts();
  }, [user?.id]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ contact: EmergencyContactDTO }>('/api/emergency-contacts', {
        method: 'POST',
        body: JSON.stringify({ name, relationship, phone, city, isPrimary }),
      });
      setContacts((prev) =>
        res.contact.isPrimary
          ? [res.contact, ...prev.map((c) => ({ ...c, isPrimary: false }))]
          : [res.contact, ...prev]
      );
      setName('');
      setPhone('');
      setIsPrimary(false);
      showToast('Emergency contact added.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add contact.', 'error');
    }
  };

  const handleDelete = async (c: EmergencyContactDTO) => {
    const ok = await confirmAction({
      title: `Remove ${c.name}?`,
      message: 'This contact will no longer be notified in rental safety emergencies.',
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/emergency-contacts/${c.id}`, { method: 'DELETE' });
      setContacts((prev) => prev.filter((item) => item.id !== c.id));
      showToast('Emergency contact removed.', 'info');
    } catch {
      showToast('Could not remove contact.', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900">Emergency Contacts</h1>
        <p className="mt-1 text-sm text-stone-600">
          Keep trusted family or handover backup contacts on file for property stays, vehicle trips,
          and marine charters.
        </p>
      </div>

      {/* National Helplines */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Police Emergency', num: '15', note: '24/7 Nationwide' },
          { label: 'Rescue 1122', num: '1122', note: 'Ambulance & Fire' },
          { label: 'Motorway Police', num: '130', note: 'Highway Assistance' },
        ].map((h) => (
          <div
            key={h.num}
            className="rounded-2xl border border-stone-200 bg-white p-4 flex items-center justify-between"
          >
            <div>
              <p className="text-xs font-semibold text-stone-500">{h.label}</p>
              <p className="text-xs text-stone-400">{h.note}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 font-mono text-xl font-extrabold text-[#FF385C]">
              <PhoneCall className="h-4 w-4" />
              {h.num}
            </span>
          </div>
        ))}
      </div>

      {!user ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
          <p className="text-sm text-stone-600">Sign in to save personal emergency contacts.</p>
          <Link
            to="/login?redirect=/emergency-contacts"
            className="mt-4 inline-block rounded-xl bg-[#FF385C] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Log in
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form
            onSubmit={handleAdd}
            className="lg:col-span-5 rounded-2xl border border-stone-200 bg-white p-6 space-y-4 h-fit"
          >
            <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#FF385C]" />
              Add Trusted Contact
            </h2>
            <div>
              <label htmlFor="em-name" className="block text-xs font-semibold text-stone-700 mb-1">
                Full Name
              </label>
              <input
                id="em-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="em-rel" className="block text-xs font-semibold text-stone-700 mb-1">
                Relationship
              </label>
              <input
                id="em-rel"
                type="text"
                required
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="em-phone" className="block text-xs font-semibold text-stone-700 mb-1">
                Mobile Number
              </label>
              <input
                id="em-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="03001234567"
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="em-city" className="block text-xs font-semibold text-stone-700 mb-1">
                City
              </label>
              <input
                id="em-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isPrimary}
                onChange={(e) => setIsPrimary(e.target.checked)}
              />
              Set as Primary Emergency Contact
            </label>
            <button
              type="submit"
              className="w-full rounded-xl bg-stone-900 py-2.5 text-sm font-semibold text-white hover:bg-stone-800"
            >
              Save Contact
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {loading ? (
              <div className="space-y-3">
                {[1, 2].map((n) => (
                  <div key={n} className="h-24 rounded-2xl bg-stone-200/70 animate-pulse" />
                ))}
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-8 text-center space-y-3">
                <AlertCircle className="mx-auto h-7 w-7 text-rose-500" />
                <p className="text-sm font-semibold text-stone-900">{error}</p>
                <button
                  type="button"
                  onClick={loadContacts}
                  className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white"
                >
                  Retry
                </button>
              </div>
            ) : contacts.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
                No emergency contacts saved yet.
              </div>
            ) : (
              contacts.map((c) => (
                <div
                  key={c.id}
                  className="rounded-2xl border border-stone-200 bg-white p-5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="h-5 w-5 text-[#FF385C] mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-stone-900">
                        {c.name}{' '}
                        {c.isPrimary && (
                          <span className="ml-1.5 text-[11px] font-semibold uppercase text-emerald-700">
                            · Primary
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-stone-500">
                        {c.relationship} {c.city ? `· ${c.city}` : ''}
                      </p>
                      <p className="mt-1 font-mono text-xs font-semibold text-stone-800">
                        {c.phone}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(c)}
                    aria-label={`Remove ${c.name}`}
                    className="rounded-lg border border-stone-200 p-2 text-stone-500 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
