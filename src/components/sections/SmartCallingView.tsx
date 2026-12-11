import { Mail, MessageSquare, Phone, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { ContactEntry, DeviceTelemetry } from '../../types/aaiyra';

interface SmartCallingViewProps {
  contacts: ContactEntry[];
  androidDevice?: DeviceTelemetry;
  onAddContact: (c: Omit<ContactEntry, 'id'>) => Promise<void>;
  onDeleteContact: (id: string) => Promise<void>;
  onDispatchPhoneAction: (
    action: string,
    target: string,
    message?: string,
    subject?: string
  ) => Promise<void>;
}

export function SmartCallingView({
  contacts,
  androidDevice,
  onAddContact,
  onDeleteContact,
  onDispatchPhoneAction,
}: SmartCallingViewProps) {
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  const [reviewModal, setReviewModal] = useState<{
    type: 'call' | 'whatsapp' | 'email';
    contact: ContactEntry;
  } | null>(null);
  const [messageBody, setMessageBody] = useState('');
  const [emailSubject, setEmailSubject] = useState('');

  const filtered = contacts.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.includes(search) ||
      (c.email && c.email.toLowerCase().includes(search.toLowerCase()))
  );

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    await onAddContact({ name: name.trim(), phone: phone.trim(), whatsapp: phone.trim(), email: email.trim() });
    setName('');
    setPhone('');
    setEmail('');
  };

  const confirmAndSend = async () => {
    if (!reviewModal) return;
    const { type, contact } = reviewModal;
    if (type === 'call') {
      await onDispatchPhoneAction('call_contact', contact.name);
      if (!androidDevice?.connected) {
        window.location.href = `tel:${contact.phone}`;
      }
    } else if (type === 'whatsapp') {
      await onDispatchPhoneAction('send_whatsapp', contact.name, messageBody);
      if (!androidDevice?.connected) {
        const clean = (contact.whatsapp || contact.phone).replace(/[^0-9+]/g, '');
        window.open(`https://wa.me/${clean}?text=${encodeURIComponent(messageBody)}`, '_blank', 'noopener');
      }
    } else if (type === 'email') {
      const targetEmail = contact.email || contact.name;
      await onDispatchPhoneAction('compose_email', targetEmail, messageBody, emailSubject);
      if (!androidDevice?.connected && contact.email) {
        window.location.href = `mailto:${contact.email}?subject=${encodeURIComponent(
          emailSubject
        )}&body=${encodeURIComponent(messageBody)}`;
      }
    }
    setReviewModal(null);
    setMessageBody('');
    setEmailSubject('');
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0D121E] border border-white/10 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Aaiyra Smart Calling & Communication</h2>
          <p className="text-sm text-slate-400 mt-1">
            {androidDevice?.connected
              ? `Connected to ${androidDevice.name} · Calls & messages always require your confirmation.`
              : 'Manage contacts, confirm calls/WhatsApp/emails, or pair your Android phone in Aaiyra Connect.'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Add Contact */}
        <form
          onSubmit={handleSaveContact}
          className="lg:col-span-4 bg-[#0D121E] border border-white/10 rounded-2xl p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-100 border-b border-white/8 pb-3">
            Add Contact
          </h3>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name (e.g. Rahul)"
            className="w-full bg-[#07090F] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100"
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone / WhatsApp (+91...)"
            className="w-full bg-[#07090F] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 font-mono"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email (optional)"
            className="w-full bg-[#07090F] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100"
          />
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-400 text-[#07090F] text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Save Contact
          </button>
        </form>

        {/* Contact Directory */}
        <section className="lg:col-span-8 bg-[#0D121E] border border-white/10 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-3">
            <h3 className="text-base font-semibold text-slate-100">
              Saved Contacts ({contacts.length})
            </h3>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search contacts..."
                className="bg-[#07090F] border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-100"
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              No contacts saved yet. Add contacts here or sync from your paired Android Companion app.
            </p>
          ) : (
            <div className="divide-y divide-white/8">
              {filtered.map((c) => (
                <div key={c.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-slate-100">{c.name}</div>
                    <div className="text-xs text-slate-400 font-mono tabular-nums">
                      {c.phone}
                      {c.email ? ` · ${c.email}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReviewModal({ type: 'call', contact: c })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#07090F] border border-white/10 text-xs text-cyan-300 hover:border-cyan-400/50 cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5" /> Call
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewModal({ type: 'whatsapp', contact: c })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#07090F] border border-white/10 text-xs text-emerald-300 hover:border-emerald-400/50 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                    </button>
                    {c.email && (
                      <button
                        type="button"
                        onClick={() => setReviewModal({ type: 'email', contact: c })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#07090F] border border-white/10 text-xs text-violet-300 hover:border-violet-400/50 cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5" /> Email
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteContact(c.id)}
                      aria-label={`Delete ${c.name}`}
                      className="p-1.5 text-slate-500 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Explicit Confirmation Modal */}
      {reviewModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0D121E] border border-white/15 rounded-2xl p-6 space-y-4">
            <h3 className="text-lg font-semibold text-slate-100">
              {reviewModal.type === 'call'
                ? 'Confirm Phone Call'
                : reviewModal.type === 'whatsapp'
                  ? 'Review WhatsApp Message'
                  : 'Review Email'}
            </h3>
            <p className="text-sm text-slate-300">
              Recipient: <span className="font-semibold">{reviewModal.contact.name}</span> (
              <span className="font-mono">{reviewModal.contact.phone}</span>)
            </p>

            {reviewModal.type === 'email' && (
              <input
                type="text"
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                placeholder="Email subject"
                className="w-full bg-[#07090F] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100"
              />
            )}

            {reviewModal.type !== 'call' && (
              <textarea
                rows={3}
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                placeholder="Write your message..."
                className="w-full bg-[#07090F] border border-white/10 rounded-lg p-3 text-sm text-slate-100"
              />
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewModal(null)}
                className="px-4 py-2 rounded-lg border border-white/15 text-xs text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmAndSend}
                className="px-4 py-2 rounded-lg bg-cyan-400 text-[#07090F] text-xs font-semibold cursor-pointer"
              >
                Confirm & Proceed
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
