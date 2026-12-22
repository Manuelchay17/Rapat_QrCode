"use client";

import React, { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  Clock,
  MapPin,
  Users,
  Download,
  Share2,
  UserCheck,
  Check,
  UserRoundCheck,
  X,
  Printer,
  Info,
  Lock,   // Tambah icon Lock
  Unlock  // Tambah icon Unlock
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import { toggleManualOpenAction } from "../_actions"; // Penambahan: Import Server Action

interface EventData {
  id: string;
  title: string;
  description?: string | null;
  location: string;
  dateRaw: string;
  time: string;
  endTime?: string | null;
  rapat_type: "with_reg" | "no_reg";
  isManualOpen?: boolean; // Penambahan: Field isManualOpen
}

interface Participant {
  name: string;
  division: string;
  signature_data?: string;
  status: "registered" | "present";
  time: string;
}

interface ClientDetailWrapperProps {
  eventData: EventData;
}

export default function ClientDetailWrapper({ eventData }: ClientDetailWrapperProps) {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [copied, setCopied] = useState<boolean>(false);
  const [activeModal, setActiveModal] = useState<"hadir" | "belum" | null>(null);
  const [mounted, setMounted] = useState(false);

  // --- Penambahan State Baru ---
  const [isManualOpen, setIsManualOpen] = useState(eventData.isManualOpen);
  const [isToggling, setIsToggling] = useState(false);
  // -----------------------------

  const isNoReg = eventData.rapat_type === "no_reg";

  useEffect(() => {
    setMounted(true);
  }, []);

  // Kunci scroll halaman saat modal terbuka, tetapi daftar di dalam modal tetap bisa di-scroll.
  useEffect(() => {
    if (!activeModal) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [activeModal]);

  const qrUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}/scan/${eventData.id}`;
  }, [eventData.id]);

  const registrationUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    const targetPath = isNoReg ? `/events/${eventData.id}` : `/register/${eventData.id}`;
    return `${window.location.origin}${targetPath}`;
  }, [eventData.id, isNoReg]);

  
useEffect(() => {
  let cancelled = false;
  let timeout: ReturnType<typeof setTimeout>;
  let controller: AbortController | null = null;

  const fetchParticipants = async () => {
    controller = new AbortController();

    try {
      const response = await fetch(
        `/api/events/${eventData.id}/participants`,
        {
          cache: "no-store",
          signal: controller.signal,
        }
      );

      if (!response.ok) {
        throw new Error("Gagal mengambil data peserta");
      }

      const data = await response.json();

      if (!cancelled && Array.isArray(data)) {
        setParticipants(data);
      }

    } catch (error) {
      if (
        !cancelled &&
        (error as Error).name !== "AbortError"
      ) {
        console.error("Gagal sinkronisasi:", error);
      }

    } finally {
      if (!cancelled) {
        timeout = setTimeout(fetchParticipants, 15000);
      }
    }
  };

  fetchParticipants();

  return () => {
    cancelled = true;
    clearTimeout(timeout);
    controller?.abort();
  };
}, [eventData.id]);


  // --- Penambahan Fungsi Toggle ---
  const handleToggleAkses = async () => {
    setIsToggling(true);
    const newStatus = !isManualOpen;
    const res = await toggleManualOpenAction(eventData.id, newStatus);
    if (res.success) {
      setIsManualOpen(newStatus);
    } else {
      alert("Gagal mengubah status akses");
    }
    setIsToggling(false);
  };
  // --------------------------------

  const presentOnly = participants.filter(p => p.status === "present");
  const registeredOnly = participants.filter(p => p.status !== "present");

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(registrationUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) { console.error(err); }
  };

  const downloadPosterPDF = async () => {
    const element = document.getElementById("qr-poster-template");
    if (!element) return;
    element.style.display = "block";
    try {
      const canvas = await html2canvas(element, { scale: 2, useCORS: true, logging: false, backgroundColor: "#ffffff" });
      const imgData = canvas.toDataURL("image/jpeg", 0.6); 
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
      pdf.addImage(imgData, "JPEG", 0, 0, 210, 297, undefined, 'FAST');
      pdf.save(`Poster_QR_${eventData.title.replace(/\s+/g, '_')}.pdf`);
    } catch (err) {
      console.error("PDF Error:", err);
    } finally {
      element.style.display = "none";
    }
  };

  const formatIndoDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    } catch { return dateStr; }
  };

  return (
    <div className="space-y-6 md:space-y-8 relative">
      
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 mb-2 md:absolute md:-top-16 md:right-0">
        
        {/* --- Penambahan Tombol Buka Akses --- */}
        <button 
          disabled={isToggling}
          onClick={handleToggleAkses}
          className={`flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl shadow-lg transition-all active:scale-95 text-sm font-bold border ${
            isManualOpen 
            ? "bg-emerald-600 border-emerald-400 text-white" 
            : "bg-amber-600/20 border-amber-500/50 text-amber-500 hover:bg-amber-600/30"
          }`}
        >
          {isManualOpen ? <Unlock size={18} /> : <Lock size={18} />}
          {isManualOpen ? "Akses Terbuka" : "Buka Akses Manual"}
        </button>
        {/* ------------------------------------ */}

        <button 
          onClick={() => window.open(`/rekap/${eventData.id}`, '_blank')}
          className="flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg transition-all active:scale-95 text-sm font-bold"
        >
          <Printer size={18} /> Cetak Rekap
        </button>
        {!isNoReg && (
          <button 
            onClick={handleCopyLink} 
            className={`flex items-center justify-center gap-2 px-5 py-2.5 border rounded-xl transition text-sm font-bold ${
              copied ? "bg-emerald-500/10 border-emerald-500 text-emerald-500" : "bg-slate-800 border-slate-700 text-white hover:bg-slate-700 shadow-lg"
            }`}
          >
            {copied ? <Check size={18} /> : <Share2 size={18} />}
            {copied ? "Tersalin!" : "Salin Link Registrasi"}
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 md:gap-4">
        <InfoItem icon={<CalendarDays size={18} />} label="Tanggal" value={formatIndoDate(eventData.dateRaw)} />
        <InfoItem icon={<Clock size={18} />} label="Waktu" value={`${eventData.time} - ${eventData.endTime || "Selesai"}`} />
        <InfoItem icon={<MapPin size={18} />} label="Lokasi" value={eventData.location} />
        <InfoItem icon={<UserRoundCheck size={18} />} label="Hadir" value={`${presentOnly.length}`} color="text-emerald-400" />
        <InfoItem icon={<Users size={18} />} label="Total" value={`${participants.length}`} color="text-blue-400" />
      </div>
      {eventData.description && (
  <div className="bg-slate-800/40 border border-slate-700/50 rounded-[1.3rem] p-5 md:p-7 shadow-sm">
    <div className="flex items-center gap-2 mb-4 text-slate-500">
      <Info size={16} className="text-blue-400" />
      <h3 className="text-[10px] font-black uppercase tracking-widest">Deskripsi Acara</h3>
    </div>
    <div className="text-slate-300 text-sm md:text-base leading-relaxed whitespace-pre-wrap">
      {eventData.description}
    </div>
  </div>
)}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <div className="bg-slate-800 border border-slate-700 rounded-[1.3rem] p-6 md:p-8 flex flex-col items-center shadow-sm h-fit lg:sticky lg:top-6">
            <h3 className="text-[10px] font-black mb-6 text-slate-500 uppercase tracking-widest text-center">
              QR Presensi (Scan di Lokasi)
            </h3>
            <div className="p-4 bg-white rounded-[1.5rem] md:rounded-[2rem] shadow-2xl min-h-[200px] w-full max-w-[240px] flex items-center justify-center overflow-hidden">
              {mounted ? (
                <QRCodeSVG id="qr-code-svg" value={qrUrl} size={200} level="H" includeMargin={true} className="w-full h-auto" />
              ) : (
                <div className="w-[180px] h-[180px] bg-slate-100 animate-pulse rounded-xl" />
              )}
            </div>
            <button 
              disabled={!mounted}
              onClick={downloadPosterPDF}
              className="mt-8 w-full sm:w-auto flex items-center justify-center gap-2 text-blue-400 hover:text-blue-300 text-[10px] font-black tracking-widest transition group bg-blue-400/5 px-6 py-3 rounded-xl border border-blue-400/20 hover:bg-blue-400/10 disabled:opacity-50 uppercase"
            >
              <Download size={16} /> Download PDF
            </button>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-6">
          <div className="bg-slate-800 border-2 border-emerald-500/30 rounded-[1.1rem] overflow-hidden shadow-lg">
            <div className="bg-emerald-500/10 p-4 md:p-5 border-b border-emerald-500/20 flex justify-between items-center">
              <h3 className="font-bold flex items-center gap-2 text-[10px] md:text-xs text-emerald-400 uppercase tracking-widest">
                <UserCheck size={18} /> {isNoReg ? "Daftar Peserta Hadir" : "Sudah Hadir"}
              </h3>
              <button onClick={() => setActiveModal("hadir")} className="text-[10px] font-black text-blue-400 uppercase hover:underline">Lihat Semua</button>
            </div>
            <div className="p-3 md:p-5 space-y-3">
              {presentOnly.length === 0 ? <EmptyState text="Belum ada aktivitas" /> : presentOnly.slice(0, 5).map((p, i) => <ParticipantRow key={i} participant={p} isPresent={true} />)}
            </div>
          </div>

          {!isNoReg && (
            <div className="bg-slate-800 border border-slate-700 rounded-[1.1rem] overflow-hidden shadow-lg">
              <div className="bg-slate-700/30 p-4 md:p-5 border-b border-slate-700 flex justify-between items-center">
                <h3 className="font-bold flex items-center gap-2 text-[10px] md:text-xs text-slate-400 uppercase tracking-widest">
                  <Users size={18} /> Sudah Registrasi (Belum Hadir)
                </h3>
                <button onClick={() => setActiveModal("belum")} className="text-[10px] font-black text-blue-400 uppercase hover:underline">Lihat Semua</button>
              </div>
              <div className="p-3 md:p-5 space-y-3">
                {registeredOnly.length === 0 ? <EmptyState text="Semua pendaftar sudah hadir" /> : registeredOnly.slice(0, 5).map((p, i) => <ParticipantRow key={i} participant={p} isPresent={false} />)}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Poster Template */}
      <div id="qr-poster-template" style={{ display: 'none', width: '210mm', height: '297mm', position: 'fixed', top: '-10000px', left: '-10000px', backgroundColor: '#ffffff' }} >
        <div style={{ height: '100%', width: '100%', padding: '12mm', display: 'flex', flexDirection: 'column', fontFamily: 'sans-serif', color: '#000000' }} >
          <div style={{ border: '2px solid #000000', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '20mm 15mm' }}>
            <div style={{ marginBottom: '15mm', textAlign: 'center', width: '100%' }}>
              <h1 style={{ fontSize: '60px', fontWeight: '900', lineHeight: '1.1', margin: '0', letterSpacing: '-1.5px', color: '#000000' }}>
                SILAKAN SCAN <br /> DI SINI
              </h1>
              <p style={{ fontSize: '20px', marginTop: '6mm', color: '#333333', maxWidth: '150mm', margin: '6mm auto 0 auto', lineHeight: '1.5' }}>
                Arahkan kamera smartphone Anda ke kode QR untuk mengisi daftar hadir rapat secara digital.
              </p>
            </div>
            <div style={{ flex: '1', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
              <div style={{ display: 'inline-block', padding: '10mm', border: '2px solid #000000', borderRadius: '24px', backgroundColor: '#ffffff' }}>
                {mounted && (
                  <QRCodeSVG id="qr-code-svg-poster" value={qrUrl} size={480} level="H" fgColor="#000000" bgColor="#ffffff" includeMargin={false} />
                )}
              </div>
            </div>
            <div style={{ marginTop: '15mm', width: '100%', textAlign: 'center' }}>
              <div style={{ width: '80mm', height: '1.5px', backgroundColor: '#000000', margin: '0 auto 15mm auto' }}></div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Detail: dirender di body agar tidak tertimpa stacking context layout */}
      {activeModal && mounted && createPortal(
        <div className="fixed inset-0 z-[200] overflow-y-auto overscroll-contain px-4 pt-24 pb-6 sm:pt-28">
          {/* Overlay */}
          <button
            type="button"
            aria-label="Tutup modal"
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-md"
            onClick={() => setActiveModal(null)}
          />

          {/* Modal diberi jarak dari Topbar */}
          <div className="relative z-[1] mx-auto flex w-full max-w-lg flex-col overflow-hidden rounded-[1.5rem] border border-slate-700 bg-slate-900 shadow-2xl md:rounded-[2.5rem] max-h-[calc(100dvh-8rem)] sm:max-h-[calc(100dvh-9rem)]">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900 p-5 md:p-6">
              <h2 className="flex items-center gap-2 text-lg font-bold text-white md:text-xl">
                {activeModal === "hadir" ? "Detail Peserta Hadir" : "Sudah Registrasi"}
              </h2>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Tutup"
                className="rounded-full bg-slate-800 p-2 text-slate-400 transition-colors hover:text-white"
              >
                <X size={20} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 md:p-6">
              {(activeModal === "hadir" ? presentOnly : registeredOnly).length === 0 ? (
                <EmptyState text="Belum ada peserta" />
              ) : (
                (activeModal === "hadir" ? presentOnly : registeredOnly).map((p, i) => (
                  <ParticipantRow
                    key={`${p.name}-${p.time}-${i}`}
                    participant={p}
                    isPresent={activeModal === "hadir"}
                  />
                ))
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

// Sub-komponen (Tetap Sama)
function InfoItem({ icon, label, value, color = "text-blue-400" }: { icon: React.ReactNode, label: string, value: string, color?: string }) {
    return (
      <div className="bg-slate-800 border border-slate-700 rounded-2xl p-3 md:p-4 flex items-center gap-3 md:gap-4 shadow-sm hover:border-slate-600 transition-colors min-w-0">
        <div className={`${color} bg-current/10 p-2 md:p-2.5 rounded-xl shrink-0`}>{icon}</div>
        <div className="min-w-0">
          <p className="text-[8px] md:text-[10px] text-slate-500 uppercase font-black tracking-widest truncate">{label}</p>
          <p className="text-xs md:text-sm font-bold truncate text-slate-200">{value}</p>
        </div>
      </div>
    );
}
  
function ParticipantRow({ participant, isPresent }: { participant: Participant, isPresent: boolean }) {
    return (
      <div className={`flex justify-between items-center p-3 md:p-4 rounded-xl md:rounded-2xl border ${isPresent ? "bg-emerald-500/5 border-emerald-500/10" : "bg-slate-900/60 border-slate-800"}`}>
        <div className="flex items-center gap-3 md:gap-4 min-w-0">
          <div className={`w-8 h-8 md:w-10 md:h-10 shrink-0 rounded-full flex items-center justify-center text-[10px] md:text-xs font-black ${isPresent ? "bg-emerald-600 text-white" : "bg-slate-800 text-slate-500 border border-slate-700"}`}>
            {participant.name.substring(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="font-bold text-xs md:text-sm text-slate-200 truncate">{participant.name}</p>
            <p className="text-[8px] md:text-[10px] text-slate-500 uppercase font-bold truncate">{participant.division || "Umum"}</p>
          </div>
        </div>
        <span className="shrink-0 text-[9px] md:text-[10px] text-slate-500 font-mono bg-slate-950/50 px-2 md:px-3 py-1.5 rounded-lg border border-slate-800/50 ml-2">
          {participant.time || "--:--"}
        </span>
      </div>
    );
}
  
function EmptyState({ text }: { text: string }) {
    return (
      <div className="flex flex-col items-center justify-center py-8 md:py-12 text-slate-700 text-center">
        <Users size={32} className="mb-3 opacity-10" />
        <p className="text-[10px] italic font-bold tracking-widest uppercase opacity-40">{text}</p>
      </div>
    );
}