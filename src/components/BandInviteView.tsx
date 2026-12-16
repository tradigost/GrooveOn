import React, { useMemo, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  LogIn,
  LogOut,
  MessageCircle,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { INSTRUMENTS, type Band, type BandMember, type BandRole } from '../types';
import { buildWhatsAppInvite, isValidInviteCode, normalizeInviteCode } from '../utils/musicTheory';
import { summarizeBandPresence } from '../utils/presence';

interface BandInviteViewProps {
  band: Band;
  allUserBands: Band[];
  members: BandMember[];
  presenceNowMs: number;
  effectiveRole: BandRole;
  isCloudMode: boolean;
  userEmail: string | null;
  userName: string | null;
  userUid: string | null;
  authBusy: boolean;
  pendingJoinCode: string;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onCreateNewBand: (bandName: string, instrument: string) => Promise<void>;
  onJoinByCode: (code: string, displayName: string, instrument: string) => Promise<void>;
  onSelectBand: (bandId: string) => void;
  onRegenerateInviteCode: () => Promise<void>;
  onUpdateMemberInstrument: (memberUid: string, instrument: string) => void;
  onRemoveMember: (memberUid: string) => void;
  onAddDemoMember: (name: string, instrument: string) => void;
}

export function BandInviteView({
  band,
  allUserBands,
  members,
  presenceNowMs,
  effectiveRole,
  isCloudMode,
  userEmail,
  userName,
  userUid,
  authBusy,
  pendingJoinCode,
  onGoogleSignIn,
  onSignOut,
  onCreateNewBand,
  onJoinByCode,
  onSelectBand,
  onRegenerateInviteCode,
  onUpdateMemberInstrument,
  onRemoveMember,
  onAddDemoMember,
}: BandInviteViewProps) {
  const isLeader = effectiveRole === 'leader';
  const [copied, setCopied] = useState(false);
  const [joinCode, setJoinCode] = useState(pendingJoinCode || '');
  const [joinName, setJoinName] = useState(userName || '');
  const [joinInstrument, setJoinInstrument] = useState<string>(INSTRUMENTS[1]);
  const [joinStatus, setJoinStatus] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [joinBusy, setJoinBusy] = useState(false);

  const [newBandName, setNewBandName] = useState('');
  const [newBandInstrument, setNewBandInstrument] = useState<string>(INSTRUMENTS[1]);
  const [showCreateBand, setShowCreateBand] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://sahneakisi.app';
  const presence = useMemo(
    () => summarizeBandPresence(members, presenceNowMs),
    [members, presenceNowMs],
  );
  const inviteData = useMemo(
    () =>
      buildWhatsAppInvite({
        origin,
        bandName: band.name,
        leaderName: band.leaderName,
        inviteCode: band.inviteCode,
      }),
    [origin, band.name, band.leaderName, band.inviteCode],
  );

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(inviteData.joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  async function handleJoinSubmit(e: React.FormEvent) {
    e.preventDefault();
    setJoinStatus(null);
    const normalized = normalizeInviteCode(joinCode);
    if (!isValidInviteCode(normalized)) {
      setJoinStatus({ type: 'error', text: 'Lütfen geçerli bir davet kodu girin (örn: SHN-7K4M).' });
      return;
    }

    if (!isCloudMode) {
      // In demo mode, let user test joining locally or prompt cloud sign-in
      if (normalized === normalizeInviteCode(band.inviteCode)) {
        const cleanName = joinName.trim() || 'Yeni Üye';
        onAddDemoMember(cleanName, joinInstrument);
        setJoinStatus({
          type: 'success',
          text: `${cleanName} (${joinInstrument}) gruba eklendi! Gerçek çoklu cihaz senkronizasyonu için Google ile giriş yapın.`,
        });
        setJoinCode('');
        return;
      }
      setJoinStatus({
        type: 'error',
        text: 'Başka bir grubun davet koduna katılmak için önce yukarıdan Google ile giriş yapın.',
      });
      return;
    }

    setJoinBusy(true);
    try {
      await onJoinByCode(normalized, joinName.trim() || userName || 'Müzisyen', joinInstrument);
      setJoinStatus({ type: 'success', text: 'Gruba başarıyla katıldınız! Canlı sahne eşitlendi.' });
      setJoinCode('');
    } catch (err) {
      setJoinStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gruba katılırken bir hata oluştu.',
      });
    } finally {
      setJoinBusy(false);
    }
  }

  async function handleCreateBandSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newBandName.trim()) return;
    await onCreateNewBand(newBandName.trim(), newBandInstrument);
    setNewBandName('');
    setShowCreateBand(false);
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 py-6 pb-24 lg:pb-10" data-testid="band-invite-view">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/8">
          <div>
            <h1 className="text-2xl lg:text-3xl font-display font-bold text-white tracking-tight">
              Grup Yönetimi & WhatsApp Daveti
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Ekip arkadaşlarını WhatsApp’tan tek dokunuşla davet et, sahnede tüm ekranları anlık eşitle.
            </p>
          </div>
          {isCloudMode && (
            <button
              type="button"
              onClick={() => setShowCreateBand((v) => !v)}
              className="px-4 py-2 text-xs font-semibold bg-[#1B1F29] hover:bg-[#242936] text-white border border-white/10 rounded-lg whitespace-nowrap shrink-0"
            >
              Yeni Grup Kur
            </button>
          )}
        </div>

        {/* Cloud Sync / Google Login Banner */}
        <div className="bg-[#12141A] border border-white/8 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Cloud className={`w-4 h-4 ${isCloudMode ? 'text-emerald-400' : 'text-amber-400'}`} />
              <span>
                {isCloudMode
                  ? `Canlı Bulut Senkronizasyonu Aktif (${userEmail || userName})`
                  : 'Hızlı Demo Sahne Modu — Çoklu Cihaz Senkronizasyonu İçin Giriş Yap'}
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
              {isCloudMode
                ? 'Yaptığın her şarkı değişikliği, setlist güncellemesi ve canlı sahne işareti Firestore üzerinden tüm grup üyelerinin telefonlarına anlık olarak aktarılır.'
                : 'Şu an tüm özellikleri yerel olarak test edebilirsin. Grup arkadaşlarının kendi telefonlarından WhatsApp linkiyle bağlanıp canlı şarkıyı görmesi için Google hesabınla canlı odayı başlat.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isCloudMode ? (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-xs font-medium bg-[#1B1F29] hover:bg-[#252A38] text-slate-200 border border-white/10 rounded-lg whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Çıkış Yap
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={onGoogleSignIn}
                data-testid="google-signin-btn"
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 rounded-lg transition-colors whitespace-nowrap"
              >
                <LogIn className="w-4 h-4" />
                {authBusy ? 'Bağlanıyor...' : 'Google ile Canlı Odayı Aç'}
              </button>
            )}
          </div>
        </div>

        {/* Band Switcher (when signed into multiple bands) */}
        {isCloudMode && allUserBands.length > 1 && (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-slate-400">Aktif Grubun:</span>
            {allUserBands.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onSelectBand(b.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  b.id === band.id
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : 'bg-[#12141A] border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                {b.name}
              </button>
            ))}
          </div>
        )}

        {/* Create New Cloud Band Form */}
        {isCloudMode && showCreateBand && (
          <form
            onSubmit={handleCreateBandSubmit}
            className="bg-[#12141A] border border-amber-500/35 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end"
          >
            <div>
              <label htmlFor="create-band-name" className="block text-xs text-slate-300 mb-1.5">
                Yeni Grup Adı *
              </label>
              <input
                id="create-band-name"
                type="text"
                required
                maxLength={80}
                value={newBandName}
                onChange={(e) => setNewBandName(e.target.value)}
                placeholder="Örn: Gece Yolcuları Cover Band"
                className="w-full bg-[#0A0B0E] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label htmlFor="create-band-inst" className="block text-xs text-slate-300 mb-1.5">
                Senin Enstrümanın
              </label>
              <select
                id="create-band-inst"
                value={newBandInstrument}
                onChange={(e) => setNewBandInstrument(e.target.value)}
                className="w-full bg-[#0A0B0E] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
              >
                {INSTRUMENTS.map((inst) => (
                  <option key={inst} value={inst}>
                    {inst}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="min-h-[42px] px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm rounded-lg"
            >
              Grubu Oluştur
            </button>
          </form>
        )}

        {/* MAIN 2-COLUMN GRID: WHATSAPP INVITE + JOIN BY CODE */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* WhatsApp Invite Card */}
          <div className="lg:col-span-7 bg-[#12141A] border border-white/8 rounded-xl p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-display font-bold text-white">
                    WhatsApp’tan Ekibi Davet Et
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Grup: <span className="text-slate-200 font-medium">{band.name}</span> · Kurucu: {band.leaderName}
                  </p>
                </div>
                {isLeader && (
                  <button
                    type="button"
                    disabled={regenerating}
                    onClick={async () => {
                      setRegenerating(true);
                      try {
                        await onRegenerateInviteCode();
                      } finally {
                        setRegenerating(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-400 hover:text-white bg-[#1B1F29] rounded-lg border border-white/10 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? 'animate-spin' : ''}`} />
                    Kodu Yenile
                  </button>
                )}
              </div>

              {/* Invite Code Box */}
              <div className="bg-[#0A0B0E] border border-white/10 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-xs text-slate-400 block">Grup Davet Kodu</span>
                  <span
                    data-testid="band-invite-code"
                    className="text-2xl font-mono font-bold tracking-widest text-amber-400 tabular-nums"
                  >
                    {band.inviteCode}
                  </span>
                </div>
                <div className="text-xs text-slate-500 font-mono truncate max-w-[260px]" title={inviteData.joinUrl}>
                  {inviteData.joinUrl}
                </div>
              </div>

              {/* WhatsApp Message Preview */}
              <div className="bg-[#0A0B0E] border border-white/6 rounded-lg p-3.5 text-xs text-slate-300 whitespace-pre-line leading-relaxed font-sans">
                {inviteData.messageText}
              </div>
            </div>

            {/* WhatsApp & Copy CTA Row */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <a
                href={inviteData.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="whatsapp-invite-link"
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm rounded-lg transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp ile Grubu Davet Et
              </a>
              <button
                type="button"
                onClick={handleCopyLink}
                data-testid="copy-invite-link-btn"
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#1B1F29] hover:bg-[#242936] text-white font-medium text-sm rounded-lg border border-white/10 transition-colors whitespace-nowrap"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Link Kopyalandı' : 'Linki Kopyala'}
              </button>
            </div>
          </div>

          {/* Join Band by Code Card */}
          <div className="lg:col-span-5 bg-[#12141A] border border-white/8 rounded-xl p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-display font-bold text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-amber-400" />
                  Davet Kodu ile Katıl
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Grup liderinin WhatsApp’tan gönderdiği kodu girerek canlı sahne ekranına bağlan.
                </p>
              </div>

              <form onSubmit={handleJoinSubmit} className="space-y-3">
                <div>
                  <label htmlFor="join-code-input" className="block text-xs text-slate-300 mb-1">
                    Davet Kodu *
                  </label>
                  <input
                    id="join-code-input"
                    type="text"
                    required
                    maxLength={16}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="Örn: SHN-7K4M"
                    className="w-full bg-[#0A0B0E] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm font-mono uppercase tracking-wider text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label htmlFor="join-name-input" className="block text-xs text-slate-300 mb-1">
                    Sahne Adın
                  </label>
                  <input
                    id="join-name-input"
                    type="text"
                    maxLength={80}
                    value={joinName}
                    onChange={(e) => setJoinName(e.target.value)}
                    placeholder="Örn: Deniz"
                    className="w-full bg-[#0A0B0E] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label htmlFor="join-instrument-select" className="block text-xs text-slate-300 mb-1">
                    Enstrüman / Görev
                  </label>
                  <select
                    id="join-instrument-select"
                    value={joinInstrument}
                    onChange={(e) => setJoinInstrument(e.target.value)}
                    className="w-full bg-[#0A0B0E] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
                  >
                    {INSTRUMENTS.map((inst) => (
                      <option key={inst} value={inst}>
                        {inst}
                      </option>
                    ))}
                  </select>
                </div>

                {joinStatus && (
                  <p
                    role="status"
                    className={`text-xs px-3 py-2 rounded-lg border ${
                      joinStatus.type === 'error'
                        ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    }`}
                  >
                    {joinStatus.text}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={joinBusy}
                  className="w-full min-h-[44px] px-4 py-2.5 bg-white hover:bg-slate-200 disabled:opacity-60 text-slate-950 font-semibold text-sm rounded-lg transition-colors"
                >
                  {joinBusy ? 'Katılınıyor...' : 'Gruba Katıl'}
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* BAND ROSTER */}
        <div className="bg-[#12141A] border border-white/8 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between gap-3 flex-wrap">
            <h2 className="text-base font-display font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-amber-400" />
              Grup Kadrosu ({presence.totalCount} Müzisyen)
            </h2>
            <span
              data-testid="roster-online-summary"
              className="inline-flex items-center gap-2 text-xs font-mono tabular-nums text-emerald-400"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
              {presence.onlineCount}/{presence.totalCount} Çevrimiçi
            </span>
          </div>

          <div className="divide-y divide-white/6">
            {presence.members.map((member) => {
              const canEditInstrument = isLeader || member.uid === userUid;
              const canRemove = isLeader && member.role !== 'leader';
              return (
                <div
                  key={member.uid}
                  data-testid="band-member-row"
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative w-9 h-9 rounded-lg bg-[#1B1F29] border border-white/10 flex items-center justify-center text-xs font-display font-bold text-amber-400 shrink-0">
                      {member.displayName.slice(0, 2).toUpperCase()}
                      <span
                        title={member.statusLabel}
                        className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#12141A] ${
                          member.online ? 'bg-emerald-400' : 'bg-slate-600'
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {member.displayName}
                      </p>
                      <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-400">
                        <span className={member.role === 'leader' ? 'text-amber-400 font-medium inline-flex items-center gap-1' : ''}>
                          {member.role === 'leader' && <Shield className="w-3 h-3" />}
                          {member.role === 'leader' ? 'Kurucu / Lider' : 'Ekip Üyesi'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{member.instrument}</span>
                        <span aria-hidden="true">·</span>
                        <span className={member.online ? 'text-emerald-400 font-medium' : 'text-slate-500'}>
                          {member.statusLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pl-12 sm:pl-0">
                    {canEditInstrument && (
                      <select
                        value={member.instrument}
                        onChange={(e) => onUpdateMemberInstrument(member.uid, e.target.value)}
                        aria-label={`${member.displayName} enstrümanı`}
                        className="bg-[#0A0B0E] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                      >
                        {INSTRUMENTS.map((inst) => (
                          <option key={inst} value={inst}>
                            {inst}
                          </option>
                        ))}
                      </select>
                    )}

                    {canRemove && (
                      <button
                        type="button"
                        onClick={() => onRemoveMember(member.uid)}
                        aria-label={`${member.displayName} üyesini gruptan çıkar`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#191C24] hover:bg-rose-500/15 text-slate-400 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
