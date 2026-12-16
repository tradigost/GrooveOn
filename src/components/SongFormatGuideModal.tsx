import React, { useMemo, useState } from 'react';
import { BookOpen, Check, Copy, Play, Plus, X } from 'lucide-react';
import {
  BLANK_SONG_TEMPLATE,
  CHORDPRO_FORMAT_RULES,
  PUBLIC_DOMAIN_EXAMPLE_CONTENT,
  PUBLIC_DOMAIN_EXAMPLE_SONG,
} from '../data/songTemplates';
import { parseChordPro } from '../utils/musicTheory';

interface SongFormatGuideModalProps {
  onClose: () => void;
  onStartNewWithTemplate?: () => void;
  onPreviewExampleOnStage?: () => void;
}

export function SongFormatGuideModal({
  onClose,
  onStartNewWithTemplate,
  onPreviewExampleOnStage,
}: SongFormatGuideModalProps) {
  const [copiedMode, setCopiedMode] = useState<'none' | 'example' | 'blank'>('none');
  const [activeExampleTab, setActiveExampleTab] = useState<'katibim' | 'blank'>('katibim');

  const activeText =
    activeExampleTab === 'katibim' ? PUBLIC_DOMAIN_EXAMPLE_CONTENT : BLANK_SONG_TEMPLATE;

  const previewLines = useMemo(() => parseChordPro(activeText, 0), [activeText]);

  async function handleCopy(text: string, mode: 'example' | 'blank') {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard may be restricted in some preview frames; still show visual confirmation
    }
    setCopiedMode(mode);
    window.setTimeout(() => {
      setCopiedMode((curr) => (curr === mode ? 'none' : curr));
    }, 2000);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
      data-testid="song-format-guide-modal"
    >
      <div className="bg-[#12141A] border border-white/10 rounded-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/8">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 id="guide-modal-title" className="text-lg font-display font-bold text-white truncate">
                Şarkı & Setlist Hazırlama Rehberi
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Söz, akor ve sahne notlarını doğru formatta girip canlı setlist oluşturma şablonu
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Rehberi kapat"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* 3-Step Workflow */}
          <section aria-label="Setlist oluşturma adımları">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              3 Adımda Konser Setlisti Nasıl Oluşturulur?
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="bg-[#0A0B0E] border border-white/8 rounded-lg p-4 space-y-1.5">
                <p className="text-xs font-mono font-bold text-amber-400">ADIM 01</p>
                <p className="text-sm font-semibold text-white">Repertuara Şarkı Ekle</p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Repertuar sekmesinden şarkı adı, sanatçı, orijinal ton (Dm), BPM ve süreyi gir. Söz ve akorları aşağıdaki şablona göre yapıştır.
                </p>
              </div>
              <div className="bg-[#0A0B0E] border border-white/8 rounded-lg p-4 space-y-1.5">
                <p className="text-xs font-mono font-bold text-amber-400">ADIM 02</p>
                <p className="text-sm font-semibold text-white">Setlistte Sırala & Not Ekle</p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Setlistler sekmesinden yeni program aç, repertuardan şarkıları ekle, oklarla sırayı ayarla ve gerekirse araya 15 dk mola koy.
                </p>
              </div>
              <div className="bg-[#0A0B0E] border border-white/8 rounded-lg p-4 space-y-1.5">
                <p className="text-xs font-mono font-bold text-amber-400">ADIM 03</p>
                <p className="text-sm font-semibold text-white">Sahneye Çık & Canlı Yönet</p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  "Bu Setlist ile Sahneye Çık" butonuna bas. WhatsApp davetiyle katılan tüm ekip üyeleri çalan ve sıradaki şarkıyı canlı takip eder.
                </p>
              </div>
            </div>
          </section>

          {/* Syntax Reference */}
          <section aria-label="Söz ve akor yazım kuralları">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              Söz & Akor Yazım Kuralları (ChordPro)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {CHORDPRO_FORMAT_RULES.map((rule) => (
                <div
                  key={rule.title}
                  className="bg-[#0A0B0E] border border-white/8 rounded-lg px-4 py-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-white">{rule.title}</span>
                    <code className="text-xs font-mono text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded">
                      {rule.syntax}
                    </code>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{rule.description}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Interactive Live Example: Public Domain Song vs Blank Template */}
          <section aria-label="Örnek şarkı şablonu" className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-display font-bold text-white">
                  Canlı Örnek: {PUBLIC_DOMAIN_EXAMPLE_SONG.title.replace(' (Örnek Şablon)', '')} (Telifsiz Anonim)
                </h3>
                <p className="text-xs text-slate-400">
                  Sol taraftaki metni girdiğinde, sağ taraftaki gibi canlı sahne ekranına dönüşür.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <div className="flex items-center p-0.5 bg-[#0A0B0E] border border-white/10 rounded-lg" role="group" aria-label="Şablon seçimi">
                  <button
                    type="button"
                    onClick={() => setActiveExampleTab('katibim')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      activeExampleTab === 'katibim'
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Örnek: Kâtibim
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveExampleTab('blank')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      activeExampleTab === 'blank'
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Boş Şablon
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleCopy(activeText, activeExampleTab === 'katibim' ? 'example' : 'blank')
                  }
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 text-xs font-medium bg-[#1B1F29] hover:bg-[#252A38] text-slate-100 border border-white/10 rounded-lg transition-colors whitespace-nowrap"
                >
                  {copiedMode !== 'none' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Kopyalandı
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-amber-400" />
                      Şablonu Kopyala
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Metadata reference strip for Katibim */}
            {activeExampleTab === 'katibim' && (
              <div className="flex items-center flex-wrap gap-x-4 gap-y-1 px-4 py-2.5 bg-[#0A0B0E] border border-white/8 rounded-lg text-xs text-slate-300 font-mono">
                <span>
                  <span className="text-slate-500 font-sans">Şarkı:</span> Üsküdar'a Gider İken
                </span>
                <span>
                  <span className="text-slate-500 font-sans">Sanatçı:</span> Anonim
                </span>
                <span className="text-amber-400">Ton: {PUBLIC_DOMAIN_EXAMPLE_SONG.key}</span>
                <span>{PUBLIC_DOMAIN_EXAMPLE_SONG.bpm} BPM</span>
                <span>Süre: 3:20</span>
              </div>
            )}

            {/* Split Raw vs Stage Preview */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="flex flex-col">
                <span className="text-xs font-medium text-slate-400 mb-1.5">
                  1. Editöre Yazacağın Metin
                </span>
                <pre className="flex-1 bg-[#0A0B0E] border border-white/10 rounded-lg p-4 text-xs font-mono text-slate-200 leading-relaxed overflow-auto max-h-[340px] whitespace-pre-wrap">
                  {activeText}
                </pre>
              </div>

              <div className="flex flex-col">
                <span className="text-xs font-medium text-slate-400 mb-1.5">
                  2. Sahnede Görünecek Hali
                </span>
                <div className="flex-1 bg-[#0A0B0E] border border-white/10 rounded-lg p-4 overflow-y-auto max-h-[340px] space-y-2.5">
                  {previewLines.map((line, i) => {
                    if (line.type === 'empty') return <div key={i} className="h-2.5" />;
                    if (line.type === 'section') {
                      return (
                        <p
                          key={i}
                          className="text-xs font-display font-bold uppercase tracking-wider text-amber-400 pt-1.5"
                        >
                          {line.text}
                        </p>
                      );
                    }
                    if (line.type === 'comment') {
                      return (
                        <p
                          key={i}
                          className="text-xs text-sky-300 bg-sky-500/8 border border-sky-500/20 rounded-md px-2.5 py-1 inline-block"
                        >
                          {line.text}
                        </p>
                      );
                    }

                    const isChordOnly =
                      line.tokens.length > 0 &&
                      line.tokens.every((t) => t.chord !== null && t.lyric.trim() === '');

                    if (isChordOnly) {
                      return (
                        <div key={i} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 py-0.5">
                          {line.tokens.map((tok, ti) => (
                            <React.Fragment key={ti}>
                              <span className="text-xs font-mono font-bold text-amber-400">
                                {tok.chord}
                              </span>
                              {ti < line.tokens.length - 1 && (
                                <span className="text-slate-600 font-mono text-xs" aria-hidden="true">
                                  |
                                </span>
                              )}
                            </React.Fragment>
                          ))}
                        </div>
                      );
                    }

                    return (
                      <div key={i} className="flex flex-wrap items-end leading-snug">
                        {line.tokens.map((tok, ti) => (
                          <span key={ti} className="inline-flex flex-col mr-0.5">
                            <span className="text-[11px] font-mono font-bold text-amber-400 min-h-[1em] pr-1.5">
                              {tok.chord ?? '\u00A0'}
                            </span>
                            <span className="text-sm text-slate-100 whitespace-pre-wrap">
                              {tok.lyric || '  '}
                            </span>
                          </span>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-t border-white/8 bg-[#0E1015]">
          <p className="text-xs text-slate-400">
            İpucu: Akor girmek istemezsen sadece düz şarkı sözü de yapıştırabilirsin.
          </p>
          <div className="flex items-center gap-2.5 flex-wrap justify-end">
            {onPreviewExampleOnStage && (
              <button
                type="button"
                onClick={onPreviewExampleOnStage}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 rounded-lg transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                Örnek Şarkıyı Sahnede Aç
              </button>
            )}
            {onStartNewWithTemplate && (
              <button
                type="button"
                onClick={onStartNewWithTemplate}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Şablonla Şarkı Ekle
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-[#1B1F29] rounded-lg transition-colors"
            >
              Kapat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
