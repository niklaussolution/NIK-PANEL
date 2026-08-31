"use client";

import React, { useEffect, useMemo, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import { User } from "@/types";
import { motion } from "framer-motion";
import {
  Send, Search, Mail, MessageCircle, Check, Users as UsersIcon,
  Loader2, Eye, ExternalLink,
} from "lucide-react";
import {
  REMINDER_TEMPLATES, interpolate, TemplateVars,
} from "@/lib/reminderTemplates";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import toast from "react-hot-toast";
import axios from "axios";

// Build the variable set for a user (falls back gracefully if data is missing)
function varsForUser(u: User): TemplateVars {
  return {
    name: u.name || "there",
    plan: (u as unknown as { planName?: string }).planName || "VPS Plan",
    amount: String((u as unknown as { amount?: number }).amount || "—"),
    expiryDate: (u as unknown as { expiryDate?: string }).expiryDate || "—",
    hostname: (u as unknown as { hostname?: string }).hostname || "your-server",
  };
}

// Clean phone → digits only, ensure country code for wa.me
function waNumber(phone?: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 10) digits = "91" + digits; // default India
  if (digits.length < 11) return null;
  return digits;
}

export default function AdminRemindersPage() {
  const { currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [templateId, setTemplateId] = useState(REMINDER_TEMPLATES[0].id);
  const [channels, setChannels] = useState({ email: true, whatsapp: true });
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const snap = await getDocs(collection(db, "users"));
        setUsers(snap.docs.map((d) => d.data() as User));
      } finally {
        setLoading(false);
      }
    };
    fetchUsers();
  }, []);

  const template = REMINDER_TEMPLATES.find((t) => t.id === templateId)!;

  const filtered = useMemo(
    () =>
      users.filter(
        (u) =>
          u.name?.toLowerCase().includes(search.toLowerCase()) ||
          u.email?.toLowerCase().includes(search.toLowerCase())
      ),
    [users, search]
  );

  const selectedUsers = useMemo(
    () => users.filter((u) => selected.has(u.id)),
    [users, selected]
  );

  // Preview is based on the FIRST selected user (or a sample)
  const previewUser = selectedUsers[0];
  const previewVars: TemplateVars = previewUser
    ? varsForUser(previewUser)
    : { name: "Vasanth", plan: "Business VPS", amount: "999", expiryDate: "Jul 24, 2026", hostname: "prod-server-01" };

  const previewSubject = interpolate(template.subject, previewVars);
  const previewEmail = interpolate(template.emailBody, previewVars);
  const previewWhatsapp = interpolate(template.whatsappBody, previewVars);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const toggleAll = () =>
    setSelected((prev) =>
      prev.size === filtered.length ? new Set() : new Set(filtered.map((u) => u.id))
    );

  const handleSend = async () => {
    if (selected.size === 0) {
      toast.error("Select at least one user");
      return;
    }
    if (!channels.email && !channels.whatsapp) {
      toast.error("Select at least one channel");
      return;
    }
    setSending(true);

    try {
      // 1) Email (+ Firestore logging) via API
      if (channels.email) {
        const recipients = selectedUsers.map((u) => ({
          userId: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone,
          vars: varsForUser(u),
        }));

        const { data } = await axios.post("/api/send-reminder", {
          templateId,
          recipients,
          channels,
          sentBy: currentUser?.uid,
        });

        const { sent, failed } = data.summary;
        if (sent > 0) toast.success(`📧 Email sent to ${sent} user${sent > 1 ? "s" : ""}`);
        if (failed > 0) {
          // Surface the real reason (e.g. Resend test-mode recipient restriction)
          const firstErr = data.results?.find((r: { error?: string }) => r.error)?.error;
          toast.error(
            firstErr
              ? `${failed} email${failed > 1 ? "s" : ""} failed: ${firstErr}`
              : `${failed} email${failed > 1 ? "s" : ""} failed`,
            { duration: 8000 }
          );
        }
      }

      // 2) WhatsApp — open wa.me links (semi-automatic, admin taps send)
      if (channels.whatsapp) {
        const withPhone = selectedUsers.filter((u) => waNumber(u.phone));
        if (withPhone.length === 0) {
          toast("No selected users have a valid phone number", { icon: "📱" });
        } else {
          openWhatsAppLinks(withPhone);
          toast.success(`💬 Opening WhatsApp for ${withPhone.length} user${withPhone.length > 1 ? "s" : ""}`);
        }
      }

      setSelected(new Set());
    } catch {
      toast.error("Failed to send reminders");
    } finally {
      setSending(false);
    }
  };

  // Open wa.me links one at a time (popup-blocker friendly)
  const openWhatsAppLinks = (list: User[]) => {
    list.forEach((u, i) => {
      const num = waNumber(u.phone);
      if (!num) return;
      const msg = encodeURIComponent(interpolate(template.whatsappBody, varsForUser(u)));
      setTimeout(() => {
        window.open(`https://wa.me/${num}?text=${msg}`, "_blank");
      }, i * 600); // stagger so browser doesn't block
    });
  };

  return (
    <div className="p-6 lg:p-8 max-w-7xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Send Reminders</h1>
        <p className="text-sm text-gray-500 mt-1">
          Select users, pick a template, preview, and send via Email + WhatsApp.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LEFT — Selection */}
        <div className="space-y-6">
          {/* User selector */}
          <div className="bg-white rounded-[16px] border border-gray-100 shadow-card overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UsersIcon className="w-4 h-4 text-[#FF6B00]" />
                <h2 className="text-sm font-semibold text-gray-900">
                  Select Users
                </h2>
                {selected.size > 0 && (
                  <Badge variant="warning">{selected.size} selected</Badge>
                )}
              </div>
              <button
                onClick={toggleAll}
                className="text-xs font-medium text-[#0066FF] hover:underline"
              >
                {selected.size === filtered.length && filtered.length > 0 ? "Deselect all" : "Select all"}
              </button>
            </div>

            <div className="px-5 py-3 border-b border-gray-50">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name or email..."
                  className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-[10px] outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-blue-100 transition-all"
                />
              </div>
            </div>

            <div className="max-h-[340px] overflow-y-auto divide-y divide-gray-50">
              {loading ? (
                <div className="p-10 flex justify-center">
                  <Loader2 className="w-6 h-6 text-[#FF6B00] animate-spin" />
                </div>
              ) : filtered.length === 0 ? (
                <div className="p-10 text-center text-sm text-gray-400">No users found</div>
              ) : (
                filtered.map((user) => {
                  const isSel = selected.has(user.id);
                  const hasPhone = !!waNumber(user.phone);
                  return (
                    <button
                      key={user.id}
                      onClick={() => toggle(user.id)}
                      className="w-full flex items-center gap-3 px-5 py-3 hover:bg-gray-50/70 transition-colors text-left"
                    >
                      <div
                        className={`w-5 h-5 rounded-[6px] border flex items-center justify-center flex-shrink-0 transition-colors ${
                          isSel ? "bg-[#FF6B00] border-[#FF6B00]" : "border-gray-300"
                        }`}
                      >
                        {isSel && <Check className="w-3 h-3 text-white" />}
                      </div>
                      <div className="w-8 h-8 bg-[#FF6B00] rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                        {(user.name || "U")[0].toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-gray-900 truncate">{user.name || "—"}</p>
                        <p className="text-xs text-gray-400 truncate">{user.email}</p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <span title="Has email">
                          <Mail className="w-3.5 h-3.5 text-gray-300" />
                        </span>
                        <MessageCircle
                          className={`w-3.5 h-3.5 ${hasPhone ? "text-green-400" : "text-gray-200"}`}
                        />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Template picker */}
          <div className="bg-white rounded-[16px] border border-gray-100 shadow-card p-5">
            <h2 className="text-sm font-semibold text-gray-900 mb-3">Choose Template</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {REMINDER_TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTemplateId(t.id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-[10px] border text-left transition-all ${
                    templateId === t.id
                      ? "border-[#FF6B00] bg-orange-50"
                      : "border-gray-150 hover:border-gray-300"
                  }`}
                >
                  <span className="text-lg">{t.emoji}</span>
                  <span className={`text-sm font-medium ${templateId === t.id ? "text-[#FF6B00]" : "text-gray-700"}`}>
                    {t.name}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Channels + Send */}
          <div className="bg-white rounded-[16px] border border-gray-100 shadow-card p-5">
            <h2 className="text-sm font-semibold text-gray-900 mb-3">Channels</h2>
            <div className="flex gap-3 mb-5">
              <button
                onClick={() => setChannels((c) => ({ ...c, email: !c.email }))}
                className={`flex-1 flex items-center gap-2 px-4 py-3 rounded-[12px] border transition-all ${
                  channels.email ? "border-[#0066FF] bg-blue-50" : "border-gray-150"
                }`}
              >
                <Mail className={`w-4 h-4 ${channels.email ? "text-[#0066FF]" : "text-gray-400"}`} />
                <span className={`text-sm font-medium ${channels.email ? "text-[#0066FF]" : "text-gray-500"}`}>Email</span>
                {channels.email && <Check className="w-3.5 h-3.5 text-[#0066FF] ml-auto" />}
              </button>
              <button
                onClick={() => setChannels((c) => ({ ...c, whatsapp: !c.whatsapp }))}
                className={`flex-1 flex items-center gap-2 px-4 py-3 rounded-[12px] border transition-all ${
                  channels.whatsapp ? "border-green-500 bg-green-50" : "border-gray-150"
                }`}
              >
                <MessageCircle className={`w-4 h-4 ${channels.whatsapp ? "text-green-600" : "text-gray-400"}`} />
                <span className={`text-sm font-medium ${channels.whatsapp ? "text-green-600" : "text-gray-500"}`}>WhatsApp</span>
                {channels.whatsapp && <Check className="w-3.5 h-3.5 text-green-600 ml-auto" />}
              </button>
            </div>

            <Button
              onClick={handleSend}
              loading={sending}
              size="lg"
              className="w-full gap-2"
              disabled={selected.size === 0}
            >
              {sending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Sending...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Send to {selected.size} user{selected.size !== 1 ? "s" : ""}
                </>
              )}
            </Button>

            {channels.whatsapp && (
              <p className="text-xs text-gray-400 mt-3 flex items-start gap-1.5">
                <ExternalLink className="w-3 h-3 mt-0.5 flex-shrink-0" />
                WhatsApp opens pre-filled chats in new tabs — tap send in each. Allow popups for this site.
              </p>
            )}
          </div>
        </div>

        {/* RIGHT — Live Preview */}
        <div className="space-y-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
            <Eye className="w-4 h-4 text-gray-400" />
            Live Preview
            {previewUser ? (
              <Badge variant="info">for {previewUser.name}</Badge>
            ) : (
              <Badge variant="neutral">sample data</Badge>
            )}
          </div>

          {/* Email preview */}
          {channels.email && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-[16px] border border-gray-100 shadow-card overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100 flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-[#0066FF]" />
                <span className="text-xs font-semibold text-gray-600">Email Preview</span>
              </div>
              <div className="p-5">
                <div className="pb-3 border-b border-gray-50 mb-3">
                  <p className="text-xs text-gray-400">Subject</p>
                  <p className="text-sm font-semibold text-gray-900">{previewSubject}</p>
                </div>
                <div className="text-sm text-gray-600 whitespace-pre-line leading-relaxed">
                  {previewEmail}
                </div>
              </div>
            </motion.div>
          )}

          {/* WhatsApp preview */}
          {channels.whatsapp && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-[16px] border border-gray-100 shadow-card overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100 flex items-center gap-2">
                <MessageCircle className="w-3.5 h-3.5 text-green-600" />
                <span className="text-xs font-semibold text-gray-600">WhatsApp Preview</span>
              </div>
              <div className="p-5 bg-[#e5ddd5]/30">
                <div className="bg-[#dcf8c6] rounded-[12px] rounded-tr-none p-3 max-w-[85%] ml-auto shadow-sm">
                  <p className="text-sm text-gray-800 whitespace-pre-line leading-relaxed">
                    {previewWhatsapp}
                  </p>
                  <p className="text-[10px] text-gray-500 text-right mt-1">12:30 PM ✓✓</p>
                </div>
              </div>
            </motion.div>
          )}

          {!channels.email && !channels.whatsapp && (
            <div className="bg-gray-50 rounded-[16px] border border-dashed border-gray-200 p-10 text-center">
              <p className="text-sm text-gray-400">Select a channel to see the preview</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
