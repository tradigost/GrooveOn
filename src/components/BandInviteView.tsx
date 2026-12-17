import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  Copy,
  LogIn,
  LogOut,
  MessageCircle,
  RefreshCw,
  Share2,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { INSTRUMENTS, type Band, type BandMember, type BandRole } from '../types';
import { isEmbeddedInAppBrowser } from '../utils/authErrors';
import { buildWhatsAppInvite, isValidInviteCode, normalizeInviteCode } from '../utils/musicTheory';
import { resolvePublicAppOrigin } from '../utils/mobileLinks';
import { summarizeBandPresence } from '../utils/presence';
import { isNativeMobile, shareInviteContent, triggerHaptic } from '../services/nativeBridge';

interface BandInviteViewProps {
  band: Band;
  allUserBands: Band[];
  members: BandMember[];
  presenceNowMs: number;
  effectiveRole: BandRole;
  isAuthenticated: boolean;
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
  isAuthenticated,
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

  const embeddedBrowser = useMemo(
    () => isEmbeddedInAppBrowser(undefined, isNativeMobile()),
    [],
  );

  useEffect(() => {
    if (pendingJoinCode) {
      setJoinCode(pendingJoinCode);
    }
  }, [pendingJoinCode]);

  useEffect(() => {
    if (userName && !joinName) {
      setJoinName(userName);
    }
  }, [userName, joinName]);

  const origin = useMemo(
    () =>
      resolvePublicAppOrigin({
        configuredOrigin: import.meta.env.VITE_PUBLIC_APP_URL,
        windowOrigin: typeof window !== 'undefined' ? window.location.origin : undefined,
        isNative: isNativeMobile(),
      }),
    [],
  );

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
    void triggerHaptic('success');
    try {
      await navigator.clipboard.writeText(inviteData.joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  async function handleNativeShare() {
    void triggerHaptic('light');
    const shared = await shareInviteContent({
      title: `${band.name} — GrooveOn Canlı Sahne Daveti`,
      text: inviteData.messageText,
      url: inviteData.joinUrl,
    });
    if (!shared) {
      await handleCopyLink();
    }
  }

  async function handleJoinSubmit(e: React.FormEvent) {
    e.preventDefault();
    setJoinStatus(null);
    const normalized = normalizeInviteCode(joinCode);
    if (!isValidInviteCode(normalized)) {
      void triggerHaptic('warning');
      setJoinStatus({ type: 'error', text: 'Lütfen geçerli bir davet kodu girin (örn: SHN-7K4M).' });
      return;
    }

    if (!isAuthenticated) {
      if (normalized === normalizeInviteCode(band.inviteCode)) {
        void triggerHaptic('success');
        const cleanName = joinName.trim() || 'Yeni Üye';
        onAddDemoMember(cleanName, joinInstrument);
        setJoinStatus({
          type: 'success',
          text: `${cleanName} (${joinInstrument}) gruba eklendi! Gerçek çoklu cihaz senkronizasyonu için Google ile giriş yapın.`,
        });
        setJoinCode('');
        return;
      }
      void triggerHaptic('warning');
      setJoinStatus({
        type: 'error',
        text: 'Başka bir grubun davet koduna katılmak için önce Google ile giriş yapın.',
      });
      return;
    }

    setJoinBusy(true);
    try {
      await onJoinByCode(normalized, joinName.trim() || userName || 'Müzisyen', joinInstrument);
      void triggerHaptic('success');
      setJoinStatus({ type: 'success', text: 'Gruba başarıyla katıldınız! Canlı sahne eşitlendi.' });
      setJoinCode('');
    } catch (err) {
      void triggerHaptic('warning');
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
    void triggerHaptic('medium');
    await onCreateNewBand(newBandName.trim(), newBandInstrument);
    setNewBandName('');
    setShowCreateBand(false);
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 py-5 pb-tab-safe md:pb-10" data-testid="band-invite-view">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-white/8">
          <div>
            <h1 className="text-2xl lg:text-3xl font-display font-bold text-white tracking-tight">
              Grup Yönetimi &amp; WhatsApp Daveti
            </h1>
            <p className="text-sm text-[#B3B3B3] mt-1">
              Ekip arkadaşlarını WhatsApp’tan tek dokunuşla davet et, sahnede tüm ekranları anlık eşitle.
            </p>
          </div>
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => {
                void triggerHaptic('light');
                setShowCreateBand((v) => !v);
              }}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#242424] hover:bg-[#282828] text-white border border-white/10 rounded-full whitespace-nowrap shrink-0"
            >
              Yeni Grup Kur
            </button>
          )}
        </div>

        {/* Cloud Sync / Google Login Banner */}
        <div className="bg-[#181818] border border-white/8 rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Cloud
                  className={`w-4 h-4 ${
                    isCloudMode
                      ? 'text-[#1ED760]'
                      : isAuthenticated
                        ? 'text-[#1DB954]'
                        : 'text-[#FFA42B]'
                  }`}
                />
                <span>
                  {isCloudMode
                    ? `Canlı Bulut Senkronizasyonu Aktif (${userEmail || userName})`
                    : isAuthenticated
                      ? `Google Oturumu Açık (${userEmail || userName}) — Davet Kodu Bekleniyor`
                      : 'Hızlı Demo Sahne Modu — Çoklu Cihaz Senkronizasyonu İçin Giriş Yap'}
                </span>
              </div>
              <p className="text-xs text-[#B3B3B3] leading-relaxed max-w-2xl">
                {isCloudMode
                  ? 'Yaptığın her şarkı değişikliği, setlist güncellemesi ve canlı sahne işareti Firestore üzerinden tüm grup üyelerinin telefonlarına anlık olarak aktarılır.'
                  : isAuthenticated
                    ? 'Google hesabın bağlandı! Aşağıdaki Davet Kodu ile Katıl kartından Gruba Katıl’a dokunabilir veya sağ üstten Yeni Grup Kur ile kendi sahneni açabilirsin.'
                    : 'Şu an tüm özellikleri yerel olarak test edebilirsin. Grup arkadaşlarının kendi telefonlarından WhatsApp linkiyle bağlanıp canlı şarkıyı görmesi için Google hesabınla canlı odayı başlat.'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#242424] hover:bg-[#282828] text-white border border-white/10 rounded-full whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Çıkış Yap
                </button>
              ) : (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => {
                    void triggerHaptic('medium');
                    void onGoogleSignIn();
                  }}
                  data-testid="google-signin-btn"
                  className="inline-flex items-center gap-2 min-h-[48px] px-5 py-2.5 text-sm font-bold bg-[#1DB954] hover:bg-[#1ED760] active:bg-[#169C46] active:scale-[0.97] disabled:opacity-60 text-black rounded-full transition-all whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4" />
                  {authBusy ? 'Bağlanıyor...' : 'Google ile Canlı Odayı Aç'}
                </button>
              )}
            </div>
          </div>

          {!isAuthenticated && embeddedBrowser && (
            <div className="bg-[#FFA42B]/10 border border-[#FFA42B]/35 rounded-xl px-3.5 py-2.5 text-xs text-[#FFA42B] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Uygulama içi tarayıcı (WhatsApp/Instagram WebView) algılandı. Google ile giriş açılmazsa sağ üstteki <strong>⋮</strong> menüsünden <strong>Chrome veya Safari’de aç</strong> seçeneğini kullanın.
              </span>
            </div>
          )}
        </div>

        {/* Band Switcher (when signed into multiple bands) */}
        {isCloudMode && allUserBands.length > 1 && (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-[#B3B3B3]">Aktif Grubun:</span>
            {allUserBands.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  void triggerHaptic('light');
                  onSelectBand(b.id);
                }}
                className={`min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                  b.id === band.id
                    ? 'bg-white text-black'
                    : 'bg-[#282828] text-white hover:bg-[#333333]'
                }`}
              >
                {b.name}
              </button>
            ))}
          </div>
        )}

        {/* Create New Cloud Band Form */}
        {isAuthenticated && showCreateBand && (
          <form
            onSubmit={handleCreateBandSubmit}
            className="bg-[#181818] border border-[#1DB954]/35 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end"
          >
            <div>
              <label htmlFor="create-band-name" className="block text-xs text-[#B3B3B3] mb-1.5">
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
                className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-[#6A6A6A] focus:outline-none focus:border-[#1DB954]"
              />
            </div>
            <div>
              <label htmlFor="create-band-inst" className="block text-xs text-[#B3B3B3] mb-1.5">
                Senin Enstrümanın
              </label>
              <select
                id="create-band-inst"
                value={newBandInstrument}
                onChange={(e) => setNewBandInstrument(e.target.value)}
                className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#1DB954]"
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
              className="min-h-[44px] px-5 py-2.5 bg-[#1DB954] hover:bg-[#1ED760] text-black font-bold text-sm rounded-full"
            >
              Grubu Oluştur
            </button>
          </form>
        )}

        {/* MAIN 2-COLUMN GRID: WHATSAPP INVITE + JOIN BY CODE */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* WhatsApp Invite Card */}
          <div className="lg:col-span-7 bg-[#181818] border border-white/8 rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-display font-bold text-white">
                    WhatsApp’tan Ekibi Davet Et
                  </h2>
                  <p className="text-xs text-[#B3B3B3] mt-0.5">
                    Grup: <span className="text-white font-medium">{band.name}</span> · Kurucu: {band.leaderName}
                  </p>
                </div>
                {isLeader && (
                  <button
                    type="button"
                    disabled={regenerating}
                    onClick={async () => {
                      void triggerHaptic('light');
                      setRegenerating(true);
                      try {
                        await onRegenerateInviteCode();
                      } finally {
                        setRegenerating(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs text-[#B3B3B3] hover:text-white bg-[#242424] rounded-full border border-white/10 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? 'animate-spin' : ''}`} />
                    Kodu Yenile
                  </button>
                )}
              </div>

              {!isCloudMode && (
                <div className="bg-[#FFA42B]/10 border border-[#FFA42B]/35 rounded-xl px-3.5 py-2.5 text-xs text-[#FFA42B] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>Demo Kodu Uyarısı:</strong> Şu an yerel demo modundasınız. Arkadaşlarının kendi telefonlarından bağlanabilmesi için önce yukarıdan Google ile giriş yapın (ardından gerçek grup kodun oluşur).
                  </span>
                </div>
              )}

              {/* Invite Code Box */}
              <div className="bg-[#121212] border border-white/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-xs text-[#B3B3B3] block">Grup Davet Kodu</span>
                  <span
                    data-testid="band-invite-code"
                    className="text-2xl font-mono font-bold tracking-widest text-[#1ED760] tabular-nums"
                  >
                    {band.inviteCode}
                  </span>
                </div>
                <div className="text-xs text-[#6A6A6A] font-mono truncate max-w-full sm:max-w-[260px]" title={inviteData.joinUrl}>
                  {inviteData.joinUrl}
                </div>
              </div>

              {/* WhatsApp Message Preview */}
              <div className="bg-[#121212] border border-white/6 rounded-xl p-3.5 text-xs text-[#B3B3B3] whitespace-pre-line leading-relaxed font-sans">
                {inviteData.messageText}
              </div>
            </div>

            {/* WhatsApp, Native Share & Copy CTA Row */}
            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <a
                href={inviteData.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="whatsapp-invite-link"
                onClick={() => {
                  void triggerHaptic('medium');
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 bg-[#1DB954] hover:bg-[#1ED760] active:bg-[#169C46] active:scale-[0.98] text-black font-bold text-sm rounded-full transition-all whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp ile Grubu Davet Et
              </a>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleNativeShare}
                  data-testid="native-share-invite-btn"
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#282828] hover:bg-[#333333] text-white font-semibold text-sm rounded-full transition-colors whitespace-nowrap"
                >
                  <Share2 className="w-4 h-4 text-[#1ED760]" />
                  Paylaş
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  data-testid="copy-invite-link-btn"
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#242424] hover:bg-[#282828] text-white font-medium text-sm rounded-full border border-white/10 transition-colors whitespace-nowrap"
                >
                  {copied ? <Check className="w-4 h-4 text-[#1ED760]" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Kopyalandı' : 'Linki Kopyala'}
                </button>
              </div>
            </div>
          </div>

          {/* Join Band by Code Card */}
          <div className="lg:col-span-5 bg-[#181818] border border-white/8 rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-display font-bold text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#1ED760]" />
                  Davet Kodu ile Katıl
                </h2>
                <p className="text-xs text-[#B3B3B3] mt-1">
                  Grup liderinin WhatsApp’tan gönderdiği kodu girerek canlı sahne ekranına bağlan.
                </p>
              </div>

              {!isAuthenticated && (
                <div className="bg-[#1DB954]/10 border border-[#1DB954]/35 rounded-xl p-3.5 space-y-2.5">
                  <p className="text-xs text-white leading-relaxed">
                    <span className="font-bold text-[#1ED760]">1. Adım:</span> Canlı gruba katılmak için önce Google hesabınla giriş yap, ardından <span className="font-semibold">Gruba Katıl</span>’a dokun.
                  </p>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => {
                      void triggerHaptic('medium');
                      void onGoogleSignIn();
                    }}
                    data-testid="join-card-google-signin-btn"
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-xs font-bold bg-[#1DB954] hover:bg-[#1ED760] active:bg-[#169C46] disabled:opacity-60 text-black rounded-full transition-all"
                  >
                    <LogIn className="w-4 h-4" />
                    {authBusy ? 'Bağlanıyor...' : '1. Adım: Google ile Giriş Yap'}
                  </button>
                </div>
              )}

              <form onSubmit={handleJoinSubmit} className="space-y-3">
                <div>
                  <label htmlFor="join-code-input" className="block text-xs text-[#B3B3B3] mb-1">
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
                    className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm font-mono uppercase tracking-wider text-white placeholder:text-[#6A6A6A] focus:outline-none focus:border-[#1DB954]"
                  />
                </div>

                <div>
                  <label htmlFor="join-name-input" className="block text-xs text-[#B3B3B3] mb-1">
                    Sahne Adın
                  </label>
                  <input
                    id="join-name-input"
                    type="text"
                    maxLength={80}
                    value={joinName}
                    onChange={(e) => setJoinName(e.target.value)}
                    placeholder="Örn: Deniz"
                    className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-[#6A6A6A] focus:outline-none focus:border-[#1DB954]"
                  />
                </div>

                <div>
                  <label htmlFor="join-instrument-select" className="block text-xs text-[#B3B3B3] mb-1">
                    Enstrüman / Görev
                  </label>
                  <select
                    id="join-instrument-select"
                    value={joinInstrument}
                    onChange={(e) => setJoinInstrument(e.target.value)}
                    className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#1DB954]"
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
                    className={`text-xs px-3 py-2 rounded-xl border ${
                      joinStatus.type === 'error'
                        ? 'bg-[#F15E6C]/10 border-[#F15E6C]/35 text-[#F15E6C]'
                        : 'bg-[#1DB954]/10 border-[#1DB954]/35 text-[#1ED760]'
                    }`}
                  >
                    {joinStatus.text}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={joinBusy}
                  className="w-full min-h-[48px] px-4 py-2.5 bg-white hover:bg-white/90 active:scale-[0.98] disabled:opacity-60 text-black font-bold text-sm rounded-full transition-all"
                >
                  {joinBusy ? 'Katılınıyor...' : 'Gruba Katıl'}
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* BAND ROSTER */}
        <div className="bg-[#181818] border border-white/8 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between gap-3 flex-wrap">
            <h2 className="text-base font-display font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#1ED760]" />
              Grup Kadrosu ({presence.totalCount} Müzisyen)
            </h2>
            <span
              data-testid="roster-online-summary"
              className="inline-flex items-center gap-2 text-xs font-mono tabular-nums text-[#1ED760]"
            >
              <span className="w-2 h-2 rounded-full bg-[#1ED760]" aria-hidden="true" />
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
                  className="px-5 py-3.5 min-h-[56px] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative w-10 h-10 rounded-full bg-[#242424] border border-white/10 flex items-center justify-center text-xs font-display font-bold text-[#1ED760] shrink-0">
                      {member.displayName.slice(0, 2).toUpperCase()}
                      <span
                        title={member.statusLabel}
                        className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-[#181818] ${
                          member.online ? 'bg-[#1ED760]' : 'bg-[#6A6A6A]'
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {member.displayName}
                      </p>
                      <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-[#B3B3B3]">
                        <span className={member.role === 'leader' ? 'text-[#FFA42B] font-medium inline-flex items-center gap-1' : ''}>
                          {member.role === 'leader' && <Shield className="w-3 h-3" />}
                          {member.role === 'leader' ? 'Kurucu / Lider' : 'Ekip Üyesi'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{member.instrument}</span>
                        <span aria-hidden="true">·</span>
                        <span className={member.online ? 'text-[#1ED760] font-medium' : 'text-[#6A6A6A]'}>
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
                        className="min-h-[40px] bg-[#121212] border border-white/10 rounded-full px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#1DB954]"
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
                        onClick={() => {
                          void triggerHaptic('warning');
                          onRemoveMember(member.uid);
                        }}
                        aria-label={`${member.displayName} üyesini gruptan çıkar`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#242424] hover:bg-[#F15E6C]/15 text-[#B3B3B3] hover:text-[#F15E6C] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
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
