import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  MessageSquarePlus,
  Paperclip,
  Scale,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import type { DisputeDTO, DisputeEvidenceDTO } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_FILES_PER_SUBMIT = 5;

interface SelectedPhoto {
  file: File;
  previewUrl: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DisputesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [disputes, setDisputes] = useState<DisputeDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // New dispute form state
  const [reason, setReason] = useState<DisputeDTO['reason']>('payment_issue');
  const [subject, setSubject] = useState('');
  const [bookingId, setBookingId] = useState('');
  const [description, setDescription] = useState('');
  const [requestedResolution, setRequestedResolution] = useState('Escrow deposit release');
  const [evidenceCaption, setEvidenceCaption] = useState('');
  const [newPhotos, setNewPhotos] = useState<SelectedPhoto[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Follow-up response + evidence state per dispute
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyMessage, setReplyMessage] = useState('');
  const [replyCaption, setReplyCaption] = useState('');
  const [replyPhotos, setReplyPhotos] = useState<SelectedPhoto[]>([]);
  const [replyBusy, setReplyBusy] = useState(false);

  // Evidence lightbox state
  const [lightboxEvidence, setLightboxEvidence] = useState<DisputeEvidenceDTO | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && lightboxEvidence) {
        setLightboxEvidence(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxEvidence]);

  const loadDisputes = () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    apiRequest<{ disputes: DisputeDTO[] }>('/api/v1/disputes')
      .then((res) => setDisputes(res.disputes))
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load dispute cases.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDisputes();
  }, [user?.id]);

  const validateAndAppendPhotos = (
    fileList: FileList | null,
    current: SelectedPhoto[],
    setter: React.Dispatch<React.SetStateAction<SelectedPhoto[]>>,
    maxAllowed = MAX_FILES_PER_SUBMIT
  ) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    const valid: SelectedPhoto[] = [];

    for (const file of incoming) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        showToast(`"${file.name}" rejected: only JPEG, PNG, or WebP images are allowed.`, 'error');
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        showToast(`"${file.name}" exceeds the 5MB maximum image size.`, 'error');
        continue;
      }
      if (current.length + valid.length >= maxAllowed) {
        showToast(`You can attach up to ${maxAllowed} photos in one submission.`, 'error');
        break;
      }
      valid.push({ file, previewUrl: URL.createObjectURL(file) });
    }

    if (valid.length > 0) {
      setter((prev) => [...prev, ...valid]);
    }
  };

  const removeSelectedPhoto = (
    index: number,
    setter: React.Dispatch<React.SetStateAction<SelectedPhoto[]>>
  ) => {
    setter((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const clearPhotos = (
    photos: SelectedPhoto[],
    setter: React.Dispatch<React.SetStateAction<SelectedPhoto[]>>
  ) => {
    photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setter([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const formData = new FormData();
      if (bookingId.trim()) formData.append('bookingId', bookingId.trim());
      formData.append('reason', reason);
      formData.append('subject', subject);
      formData.append('description', description);
      formData.append('requestedResolution', requestedResolution);
      if (evidenceCaption.trim()) formData.append('evidenceCaption', evidenceCaption.trim());
      newPhotos.forEach((p) => formData.append('evidence', p.file));

      const res = await apiRequest<{ dispute: DisputeDTO }>('/api/v1/disputes', {
        method: 'POST',
        body: formData,
      });
      setDisputes((prev) => [res.dispute, ...prev]);
      setSubject('');
      setBookingId('');
      setDescription('');
      setEvidenceCaption('');
      clearPhotos(newPhotos, setNewPhotos);
      showToast('Dispute case submitted to MyRental Resolution Desk.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Submission failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespondSubmit = async (e: React.FormEvent, dispute: DisputeDTO) => {
    e.preventDefault();
    if (!replyMessage.trim() && replyPhotos.length === 0) {
      showToast('Enter a short update or attach at least one photo.', 'error');
      return;
    }
    setReplyBusy(true);
    try {
      const formData = new FormData();
      if (replyMessage.trim()) formData.append('message', replyMessage.trim());
      if (replyCaption.trim()) formData.append('caption', replyCaption.trim());
      replyPhotos.forEach((p) => formData.append('evidence', p.file));

      const res = await apiRequest<{ dispute: DisputeDTO }>(
        `/api/v1/disputes/${dispute.id}/respond`,
        {
          method: 'POST',
          body: formData,
        }
      );
      setDisputes((prev) => prev.map((d) => (d.id === dispute.id ? res.dispute : d)));
      setReplyMessage('');
      setReplyCaption('');
      clearPhotos(replyPhotos, setReplyPhotos);
      setReplyOpenId(null);
      showToast('Response and evidence added to the case.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit response.', 'error');
    } finally {
      setReplyBusy(false);
    }
  };

  const handleResolve = async (id: string) => {
    try {
      const res = await apiRequest<{ dispute: DisputeDTO }>(`/api/v1/disputes/${id}/resolve`, {
        method: 'PATCH',
        body: JSON.stringify({ note: 'Mediation completed and escrow settled.' }),
      });
      setDisputes((prev) => prev.map((d) => (d.id === id ? res.dispute : d)));
      showToast('Dispute marked resolved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to resolve.', 'error');
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-lg font-semibold text-stone-900">Sign in to access the Dispute Center.</p>
        <Link
          to="/login?redirect=/disputes"
          className="mt-4 inline-block rounded-xl bg-[#FF385C] px-6 py-2.5 text-sm font-semibold text-white"
        >
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900">
          Dispute Resolution Center
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Fair, escrow-backed mediation for deposits, cancellations, or listing discrepancies. Attach
          handover or condition photos for faster review.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-2xl border border-stone-200 bg-white p-6 space-y-4 h-fit"
        >
          <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
            <Scale className="h-4 w-4 text-[#FF385C]" aria-hidden="true" />
            Open a New Case
          </h2>
          <div>
            <label htmlFor="dsp-reason" className="block text-xs font-semibold text-stone-700 mb-1">
              Issue Category
            </label>
            <select
              id="dsp-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value as DisputeDTO['reason'])}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
            >
              <option value="payment_issue">Payment / Deposit Refund</option>
              <option value="misrepresentation">Listing Accuracy</option>
              <option value="damage">Item Condition / Damage</option>
              <option value="no_show">Host or Renter No-Show</option>
              <option value="safety">Safety Concern</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label htmlFor="dsp-bkg" className="block text-xs font-semibold text-stone-700 mb-1">
              Booking ID (Optional)
            </label>
            <input
              id="dsp-bkg"
              type="text"
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
              placeholder="e.g., bkg-1001"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label htmlFor="dsp-subject" className="block text-xs font-semibold text-stone-700 mb-1">
              Subject
            </label>
            <input
              id="dsp-subject"
              type="text"
              required
              minLength={4}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Short summary of the issue"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="dsp-desc" className="block text-xs font-semibold text-stone-700 mb-1">
              Details (15+ characters)
            </label>
            <textarea
              id="dsp-desc"
              rows={4}
              required
              minLength={15}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-stone-300 p-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="dsp-res" className="block text-xs font-semibold text-stone-700 mb-1">
              Requested Resolution
            </label>
            <input
              id="dsp-res"
              type="text"
              value={requestedResolution}
              onChange={(e) => setRequestedResolution(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
            />
          </div>

          {/* Photo Evidence Upload */}
          <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50/70 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="dsp-evidence-input"
                className="text-xs font-semibold text-stone-800 flex items-center gap-1.5"
              >
                <ImagePlus className="h-4 w-4 text-[#FF385C]" aria-hidden="true" />
                Photo Evidence (Optional)
              </label>
              <span className="text-[11px] text-stone-500">
                JPG/PNG/WebP · max 5 photos, 5MB each
              </span>
            </div>
            <input
              id="dsp-evidence-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(e) => {
                validateAndAppendPhotos(e.target.files, newPhotos, setNewPhotos);
                e.target.value = '';
              }}
              className="block w-full text-xs text-stone-600 file:me-3 file:rounded-lg file:border-0 file:bg-stone-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-stone-800"
            />
            {newPhotos.length > 0 && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {newPhotos.map((p, idx) => (
                    <div
                      key={`${p.file.name}-${idx}`}
                      className="relative overflow-hidden rounded-lg border border-stone-200 bg-white aspect-square"
                    >
                      <img
                        src={p.previewUrl}
                        alt={p.file.name}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        aria-label={`Remove ${p.file.name}`}
                        onClick={() => removeSelectedPhoto(idx, setNewPhotos)}
                        className="absolute end-1 top-1 rounded-full bg-stone-900/80 p-1 text-white hover:bg-stone-900"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
                <label htmlFor="dsp-evidence-caption" className="sr-only">
                  Caption for evidence photos
                </label>
                <input
                  id="dsp-evidence-caption"
                  type="text"
                  maxLength={200}
                  value={evidenceCaption}
                  onChange={(e) => setEvidenceCaption(e.target.value)}
                  placeholder="Optional caption describing these photos..."
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#FF385C] py-2.5 text-sm font-semibold text-white hover:bg-[#E31C5F] disabled:opacity-50"
          >
            {submitting ? 'Submitting Case...' : 'Submit Case'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-4">
          {loading ? (
            <div className="space-y-4">
              {[1, 2].map((n) => (
                <div key={n} className="h-32 rounded-2xl bg-stone-200/70 animate-pulse" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-8 text-center space-y-3">
              <AlertCircle className="mx-auto h-7 w-7 text-rose-500" />
              <p className="text-sm font-semibold text-stone-900">{error}</p>
              <button
                type="button"
                onClick={loadDisputes}
                className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white"
              >
                Retry
              </button>
            </div>
          ) : disputes.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
              No dispute cases on your account.
            </div>
          ) : (
            disputes.map((d) => {
              const evidence = d.evidence ?? [];
              const remainingSlots = Math.max(0, 10 - evidence.length);
              const isOpen = d.status !== 'resolved' && d.status !== 'closed';
              return (
                <div
                  key={d.id}
                  className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-stone-500">
                      Case #{d.id} · {d.reason.replace('_', ' ')}
                    </span>
                    <span
                      className={`text-xs font-bold uppercase ${
                        d.status === 'resolved' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {d.status.replace('_', ' ')}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-stone-900">{d.subject}</h3>
                  <p className="text-sm text-stone-600">{d.description}</p>

                  {/* Evidence Gallery */}
                  {evidence.length > 0 && (
                    <div className="space-y-2 border-t border-stone-100 pt-3">
                      <p className="text-xs font-semibold text-stone-700 flex items-center gap-1.5">
                        <Paperclip className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
                        Attached Photo Evidence ({evidence.length})
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {evidence.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => setLightboxEvidence(ev)}
                            className="group overflow-hidden rounded-xl border border-stone-200 bg-stone-50 text-start hover:border-stone-400 transition-colors"
                          >
                            <div className="aspect-[4/3] w-full overflow-hidden bg-stone-100">
                              <img
                                src={ev.url}
                                alt={ev.caption || ev.originalName}
                                className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                              />
                            </div>
                            <div className="p-1.5">
                              <p className="truncate text-[11px] font-medium text-stone-800">
                                {ev.caption || ev.originalName}
                              </p>
                              <p className="text-[10px] text-stone-500">
                                {ev.uploadedByName} · {formatFileSize(ev.sizeBytes)}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Case Timeline Updates */}
                  <div className="space-y-2 border-t border-stone-100 pt-3">
                    {d.updates.map((u, idx) => (
                      <div key={idx} className="rounded-xl bg-stone-50 p-3 text-xs text-stone-700">
                        <span className="font-semibold text-stone-900">{u.author}: </span>
                        {u.message}
                      </div>
                    ))}
                  </div>

                  {/* Actions Row */}
                  {isOpen && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (replyOpenId === d.id) {
                            setReplyOpenId(null);
                            clearPhotos(replyPhotos, setReplyPhotos);
                            setReplyMessage('');
                            setReplyCaption('');
                          } else {
                            clearPhotos(replyPhotos, setReplyPhotos);
                            setReplyMessage('');
                            setReplyCaption('');
                            setReplyOpenId(d.id);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                      >
                        <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                        {replyOpenId === d.id ? 'Cancel Response' : 'Add Response / Photo Evidence'}
                      </button>

                      {(user.role === 'admin' || user.role === 'moderator') && (
                        <button
                          type="button"
                          onClick={() => handleResolve(d.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Mark Resolved
                        </button>
                      )}
                    </div>
                  )}

                  {/* Expandable Respond / Add Evidence Form */}
                  {isOpen && replyOpenId === d.id && (
                    <form
                      onSubmit={(e) => handleRespondSubmit(e, d)}
                      className="rounded-xl border border-stone-200 bg-stone-50/80 p-4 space-y-3"
                    >
                      <div>
                        <label
                          htmlFor={`reply-msg-${d.id}`}
                          className="block text-xs font-semibold text-stone-700 mb-1"
                        >
                          Response Note (Optional if attaching photos)
                        </label>
                        <textarea
                          id={`reply-msg-${d.id}`}
                          rows={2}
                          maxLength={1200}
                          value={replyMessage}
                          onChange={(e) => setReplyMessage(e.target.value)}
                          placeholder="Add clarifying details, handover timestamps, or context for the mediator..."
                          className="w-full rounded-lg border border-stone-300 bg-white p-2.5 text-xs"
                        />
                      </div>

                      {remainingSlots > 0 && (
                        <div className="space-y-2">
                          <label
                            htmlFor={`reply-files-${d.id}`}
                            className="block text-xs font-semibold text-stone-700"
                          >
                            Attach Photos ({Math.min(MAX_FILES_PER_SUBMIT, remainingSlots)} remaining
                            allowed · JPG/PNG/WebP max 5MB)
                          </label>
                          <input
                            id={`reply-files-${d.id}`}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            onChange={(e) => {
                              validateAndAppendPhotos(
                                e.target.files,
                                replyPhotos,
                                setReplyPhotos,
                                Math.min(MAX_FILES_PER_SUBMIT, remainingSlots)
                              );
                              e.target.value = '';
                            }}
                            className="block w-full text-xs text-stone-600 file:me-3 file:rounded-lg file:border-0 file:bg-stone-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                          />
                          {replyPhotos.length > 0 && (
                            <div className="space-y-2">
                              <div className="grid grid-cols-4 gap-2">
                                {replyPhotos.map((p, idx) => (
                                  <div
                                    key={`${p.file.name}-${idx}`}
                                    className="relative overflow-hidden rounded-lg border border-stone-200 bg-white aspect-square"
                                  >
                                    <img
                                      src={p.previewUrl}
                                      alt={p.file.name}
                                      className="h-full w-full object-cover"
                                    />
                                    <button
                                      type="button"
                                      aria-label={`Remove ${p.file.name}`}
                                      onClick={() => removeSelectedPhoto(idx, setReplyPhotos)}
                                      className="absolute end-1 top-1 rounded-full bg-stone-900/80 p-1 text-white"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                              <input
                                type="text"
                                maxLength={200}
                                value={replyCaption}
                                onChange={(e) => setReplyCaption(e.target.value)}
                                aria-label="Evidence photo caption"
                                placeholder="Short photo caption (optional)"
                                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                              />
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={replyBusy}
                          className="rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                        >
                          {replyBusy ? 'Uploading...' : 'Post Response'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Lightbox Modal for Evidence Inspection */}
      {lightboxEvidence && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Evidence photo preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setLightboxEvidence(null)}
        >
          <div
            className="relative max-w-3xl w-full rounded-2xl bg-white overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-stone-900">
                  {lightboxEvidence.caption || lightboxEvidence.originalName}
                </p>
                <p className="text-xs text-stone-500">
                  Uploaded by {lightboxEvidence.uploadedByName} ·{' '}
                  {new Date(lightboxEvidence.uploadedAt).toLocaleString()} ·{' '}
                  {formatFileSize(lightboxEvidence.sizeBytes)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close evidence preview"
                onClick={() => setLightboxEvidence(null)}
                className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-stone-950 flex items-center justify-center max-h-[72vh] overflow-auto">
              <img
                src={lightboxEvidence.url}
                alt={lightboxEvidence.caption || lightboxEvidence.originalName}
                className="max-h-[72vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
