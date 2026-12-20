import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Link2,
  MessageCircle,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import type { Song } from '../types';
import { resolvePublicAppOrigin } from '../utils/mobileLinks';
import {
  buildRepertoireShareLink,
  buildSongShareLink,
  formatRepertoireShareText,
  formatSongShareText,
  parseImportedTextOrJson,
  serializeSongsExportJson,
} from '../utils/songShare';
import { isNativeMobile, shareInviteContent, triggerHaptic } from '../services/nativeBridge';
import { useI18n } from '../i18n';

interface ShareModalProps {
  mode: 'song' | 'repertoire';
  bandName: string;
  song?: Song;
  songs: Song[];
  canImport: boolean;
  onImportSongs: (songs: Song[]) => void;
  onClose: () => void;
}

export function ShareModal({
  mode,
  bandName,
  song,
  songs,
  canImport,
  onImportSongs,
  onClose,
}: ShareModalProps) {
  const { locale, t } = useI18n();
  const [activeTab, setActiveTab] = useState<'share' | 'import'>('share');
  const [copiedKind, setCopiedKind] = useState<'none' | 'link' | 'text'>('none');
  const [importInput, setImportInput] = useState('');
  const [importStatus, setImportStatus] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  const origin = useMemo(
    () =>
      resolvePublicAppOrigin({
        configuredOrigin: import.meta.env.VITE_PUBLIC_APP_URL,
        windowOrigin: typeof window !== 'undefined' ? window.location.origin : undefined,
        isNative: isNativeMobile(),
      }),
    [],
  );

  const linkResult = useMemo(() => {
    if (mode === 'song' && song) {
      return buildSongShareLink(origin, song);
    }
    return buildRepertoireShareLink(origin, bandName, songs, locale);
  }, [mode, song, origin, bandName, songs, locale]);

  const shareText = useMemo(() => {
    if (mode === 'song' && song) {
      return formatSongShareText(song, linkResult.url, locale);
    }
    return formatRepertoireShareText(bandName, songs, linkResult.url, locale);
  }, [mode, song, bandName, songs, linkResult.url, locale]);

  const whatsappHref = useMemo(
    () => `https://wa.me/?text=${encodeURIComponent(shareText)}`,
    [shareText],
  );

  const exportSongsList = useMemo(
    () => (mode === 'song' && song ? [song] : songs),
    [mode, song, songs],
  );

  const previewParsed = useMemo(
    () => parseImportedTextOrJson(importInput, locale),
    [importInput, locale],
  );

  async function handleCopy(value: string, kind: 'link' | 'text') {
    void triggerHaptic('success');
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Clipboard may be blocked in automated or embedded browsers
    }
    setCopiedKind(kind);
    window.setTimeout(() => {
      setCopiedKind((curr) => (curr === kind ? 'none' : curr));
    }, 2200);
  }

  async function handleSystemShare() {
    void triggerHaptic('light');
    const title =
      mode === 'song' && song
        ? t('share.systemTitleSong', { title: song.title })
        : t('share.systemTitleRepertoire', { bandName });
    const ok = await shareInviteContent({
      title,
      text: shareText,
      url: linkResult.url || origin,
    });
    if (!ok) {
      await handleCopy(shareText, 'text');
    }
  }

  function handleDownloadJson() {
    void triggerHaptic('success');
    const json = serializeSongsExportJson(bandName, exportSongsList);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slugBase =
      mode === 'song' && song
        ? song.title
        : `${bandName}-${locale === 'en' ? 'repertoire' : 'repertuar'}`;
    const slug = slugBase
      .toLowerCase()
      .replace(/[^a-z0-9çğıöşü]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'grooveon';
    const a = document.createElement('a');
    a.href = url;
    a.download = `grooveon-${slug}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setImportInput(content);
      setImportStatus(null);
    };
    reader.readAsText(file, 'utf-8');
  }

  function handleConfirmImport() {
    setImportStatus(null);
    if (!previewParsed || previewParsed.songs.length === 0) {
      void triggerHaptic('warning');
      setImportStatus({
        type: 'error',
        text: t('share.importErrorInvalid'),
      });
      return;
    }
    void triggerHaptic('success');
    onImportSongs(previewParsed.songs);
    setImportStatus({
      type: 'success',
      text:
        previewParsed.songs.length === 1
          ? t('share.importSuccessSingle')
          : t('share.importSuccess', { count: previewParsed.songs.length }),
    });
    setImportInput('');
  }

  const detectedTitles = previewParsed
    ? `${previewParsed.songs
        .map((s) => s.title)
        .slice(0, 3)
        .join(', ')}${previewParsed.songs.length > 3 ? '...' : ''}`
    : '';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      data-testid="share-modal"
    >
      <div className="bg-[#181818] border border-white/10 rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden sm:my-auto shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/8 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Share2 className="w-5 h-5 text-[#1ED760] shrink-0" />
            <div className="min-w-0">
              <h2 id="share-modal-title" className="text-lg font-display font-bold text-white truncate">
                {mode === 'song' && song
                  ? t('share.headerSong', { title: song.title })
                  : songs.length === 1
                    ? t('share.headerRepertoireSingle')
                    : t('share.headerRepertoire', { count: songs.length })}
              </h2>
              <p className="text-xs text-[#B3B3B3] truncate">
                {mode === 'song' ? t('share.subtitleSong') : t('share.subtitleRepertoire')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('share.closeAria')}
            data-testid="close-share-modal-btn"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#B3B3B3] hover:text-white hover:bg-[#282828] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-tabs when Repertoire + Import allowed */}
        {mode === 'repertoire' && canImport && (
          <div className="px-5 sm:px-6 pt-3 flex items-center gap-2 border-b border-white/8 bg-[#121212]">
            <button
              type="button"
              onClick={() => setActiveTab('share')}
              className={`min-h-[40px] px-4 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'share'
                  ? 'border-[#1DB954] text-white'
                  : 'border-transparent text-[#B3B3B3] hover:text-white'
              }`}
            >
              {t('share.tabShare')}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('import')}
              data-testid="share-modal-import-tab"
              className={`min-h-[40px] px-4 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'import'
                  ? 'border-[#1DB954] text-white'
                  : 'border-transparent text-[#B3B3B3] hover:text-white'
              }`}
            >
              {t('share.tabImport')}
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {activeTab === 'share' ? (
            <>
              {linkResult.tooLong && (
                <div className="bg-[#FFA42B]/10 border border-[#FFA42B]/35 rounded-xl px-4 py-3 text-xs text-[#FFA42B]">
                  {t('share.tooLongWarning')}
                </div>
              )}

              {/* Primary Action Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="share-whatsapp-btn"
                  onClick={() => {
                    void triggerHaptic('medium');
                  }}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 bg-[#1DB954] hover:bg-[#1ED760] active:scale-[0.98] text-black font-bold text-sm rounded-full transition-all"
                >
                  <MessageCircle className="w-4 h-4" />
                  {t('share.whatsappBtn')}
                </a>

                <button
                  type="button"
                  onClick={handleSystemShare}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 bg-[#282828] hover:bg-[#333333] text-white font-semibold text-sm rounded-full transition-colors"
                >
                  <Share2 className="w-4 h-4 text-[#1ED760]" />
                  {t('share.deviceShareBtn')}
                </button>

                {linkResult.url && (
                  <button
                    type="button"
                    onClick={() => handleCopy(linkResult.url!, 'link')}
                    data-testid="share-copy-link-btn"
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 bg-[#242424] hover:bg-[#282828] border border-white/10 text-white font-medium text-xs sm:text-sm rounded-full transition-colors"
                  >
                    {copiedKind === 'link' ? (
                      <Check className="w-4 h-4 text-[#1ED760]" />
                    ) : (
                      <Link2 className="w-4 h-4 text-[#1ED760]" />
                    )}
                    {copiedKind === 'link' ? t('share.linkCopied') : t('share.copyLinkBtn')}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleCopy(shareText, 'text')}
                  data-testid="share-copy-text-btn"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 bg-[#242424] hover:bg-[#282828] border border-white/10 text-white font-medium text-xs sm:text-sm rounded-full transition-colors"
                >
                  {copiedKind === 'text' ? (
                    <Check className="w-4 h-4 text-[#1ED760]" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  {copiedKind === 'text' ? t('share.textCopied') : t('share.copyTextBtn')}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadJson}
                  data-testid="share-download-json-btn"
                  className="sm:col-span-2 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 bg-[#121212] hover:bg-[#242424] border border-white/15 text-white font-semibold text-xs sm:text-sm rounded-full transition-colors"
                >
                  <Download className="w-4 h-4 text-[#1ED760]" />
                  {t('share.downloadJsonBtn')}
                </button>
              </div>

              {/* Preview Box */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[#B3B3B3]">{t('share.previewLabel')}</span>
                <pre className="bg-[#0A0A0A] border border-white/10 rounded-xl p-3.5 text-xs font-mono text-[#B3B3B3] whitespace-pre-wrap max-h-52 overflow-y-auto leading-relaxed">
                  {shareText}
                </pre>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="bg-[#121212] border border-white/8 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[#B3B3B3] leading-relaxed">
                  {t('share.importFileHint')}
                </p>
                <label className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 bg-[#242424] hover:bg-[#282828] border border-white/10 text-white text-xs font-semibold rounded-full cursor-pointer whitespace-nowrap shrink-0">
                  <Upload className="w-3.5 h-3.5 text-[#1ED760]" />
                  {t('share.chooseFileBtn')}
                  <input
                    type="file"
                    accept=".json,.cho,.chordpro,.txt,application/json,text/plain"
                    onChange={handleFileSelected}
                    className="sr-only"
                  />
                </label>
              </div>

              <div>
                <label htmlFor="share-import-textarea" className="block text-xs font-medium text-[#B3B3B3] mb-1.5">
                  {t('share.importTextareaLabel')}
                </label>
                <textarea
                  id="share-import-textarea"
                  rows={8}
                  value={importInput}
                  onChange={(e) => {
                    setImportInput(e.target.value);
                    setImportStatus(null);
                  }}
                  placeholder={t('share.importPlaceholder')}
                  className="w-full bg-[#0A0A0A] border border-white/10 rounded-xl p-3.5 text-xs font-mono text-white placeholder:text-[#6A6A6A] focus:outline-none focus:border-[#1DB954]"
                />
              </div>

              {previewParsed && (
                <div className="bg-[#1DB954]/10 border border-[#1DB954]/35 rounded-xl px-4 py-2.5 text-xs text-[#1ED760]">
                  {previewParsed.songs.length === 1
                    ? t('share.detectedSongsSingle', { titles: detectedTitles })
                    : t('share.detectedSongs', {
                        count: previewParsed.songs.length,
                        titles: detectedTitles,
                      })}
                </div>
              )}

              {importStatus && (
                <p
                  role="status"
                  className={`text-xs px-3.5 py-2.5 rounded-xl border ${
                    importStatus.type === 'error'
                      ? 'bg-[#F15E6C]/10 border-[#F15E6C]/35 text-[#F15E6C]'
                      : 'bg-[#1DB954]/10 border-[#1DB954]/35 text-[#1ED760]'
                  }`}
                >
                  {importStatus.text}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  data-testid="import-songs-submit-btn"
                  className="min-h-[44px] px-5 py-2.5 bg-[#1DB954] hover:bg-[#1ED760] active:scale-[0.97] text-black font-bold text-sm rounded-full transition-all"
                >
                  {t('share.importSubmitBtn')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
