 "use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Download, User, FileText, ChevronLeft } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

type Participant = {
  id: string | number;
  participant_name: string;
  division: string;
  time: string;
  signature: string | null;
  isPlaceholder?: boolean;
};

type EventInfo = {
  id: string;
  title: string;
  rapat_type?: string | null;
  description?: string | null;
  location?: string | null;
  dateRaw: string;
  time?: string | null;
  endTime?: string | null;
  isManualOpen?: boolean;
};

const PAGE_SIZE = 15;

export default function RekapAbsensiPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = String(params.id);

  const [peserta, setPeserta] = useState<Participant[]>([]);
  const [eventInfo, setEventInfo] = useState<EventInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [pimpinanName, setPimpinanName] = useState("");
  const [sekretarisName, setSekretarisName] = useState("");
  const [totalPeserta, setTotalPeserta] = useState(0);
  const [loadedCount, setLoadedCount] = useState(0);
  const [allLoaded, setAllLoaded] = useState(false);
  const [pdfPreparing, setPdfPreparing] = useState(false);
  const [loadError, setLoadError] = useState("");

  const loadingPromiseRef = useRef<Promise<Participant[]> | null>(null);
  const pesertaRef = useRef<Participant[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    pesertaRef.current = peserta;
  }, [peserta]);

  const handleBack = () => {
    router.push(`/dashboard/admin/events/${eventId}`);
  };

  // Halaman pertama sudah membawa tanda tangan dari API rekap.
  // Halaman berikutnya dimuat dengan maksimal 2 request bersamaan.
  const loadRemainingPages = useCallback(
    async (
      firstPageRows: Participant[],
      total: number
    ): Promise<Participant[]> => {
      if (loadingPromiseRef.current) {
        return loadingPromiseRef.current;
      }

      const task = (async () => {
        const totalPages = Math.ceil(total / PAGE_SIZE);
        const pages = new Map<number, Participant[]>();
        pages.set(1, firstPageRows);

        let nextPage = 2;
        let loadedRows = firstPageRows.length;

        const updateVisibleRows = () => {
          // Tampilkan hanya halaman yang berurutan agar nomor peserta
          // tidak berubah ketika request selesai dalam urutan berbeda.
          const contiguousRows: Participant[] = [];

          for (let page = 1; page <= totalPages; page += 1) {
            const pageRows = pages.get(page);
            if (!pageRows) break;
            contiguousRows.push(...pageRows);
          }

          if (mountedRef.current) {
            pesertaRef.current = contiguousRows;
            setPeserta(contiguousRows);
            setLoadedCount(loadedRows);
          }
        };

        const worker = async () => {
          while (true) {
            const page = nextPage++;
            if (page > totalPages) return;

            const response = await fetch(
              `/api/events/${eventId}/rekap?page=${page}`,
              { cache: "no-store" }
            );

            if (!response.ok) {
              throw new Error(`Gagal mengambil data peserta halaman ${page}.`);
            }

            const result = await response.json();
            const pageRows = (result.peserta || []) as Participant[];
            pages.set(page, pageRows);
            loadedRows += pageRows.length;
            updateVisibleRows();
          }
        };

        // Dua worker dipilih agar request paralel tidak membebani database.
        const workerCount = Math.min(2, Math.max(0, totalPages - 1));
        const workerResults = await Promise.allSettled(
          Array.from({ length: workerCount }, () => worker())
        );

        const failedWorker = workerResults.find(
          (result): result is PromiseRejectedResult => result.status === "rejected"
        );

        if (failedWorker) {
          throw failedWorker.reason;
        }

        const allRows: Participant[] = [];
        for (let page = 1; page <= totalPages; page += 1) {
          allRows.push(...(pages.get(page) || []));
        }

        if (allRows.length !== total) {
          throw new Error(
            `Data peserta belum lengkap. Ditemukan ${allRows.length} dari ${total} peserta.`
          );
        }

        if (mountedRef.current) {
          pesertaRef.current = allRows;
          setPeserta(allRows);
          setLoadedCount(allRows.length);
          setAllLoaded(true);
          setLoadError("");
        }

        return allRows;
      })();

      loadingPromiseRef.current = task;

      try {
        return await task;
      } finally {
        loadingPromiseRef.current = null;
      }
    },
    [eventId]
  );

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    const fetchInitialData = async () => {
      try {
        setLoading(true);
        setLoadError("");
        setAllLoaded(false);
        setLoadedCount(0);
        setPeserta([]);
        pesertaRef.current = [];
        loadingPromiseRef.current = null;

        const response = await fetch(
          `/api/events/${eventId}/rekap?page=1`,
          { cache: "no-store" }
        );

        if (!response.ok) {
          throw new Error("Gagal mengambil data rekap.");
        }

        const result = await response.json();
        const firstRows = (result.peserta || []) as Participant[];

        if (cancelled) return;

        setEventInfo(result.event || null);
        setTotalPeserta(result.pagination?.total ?? firstRows.length);
        setPeserta(firstRows);
        pesertaRef.current = firstRows;
        setLoadedCount(firstRows.length);
        setLoading(false);

        const total = result.pagination?.total ?? firstRows.length;

        if (firstRows.length >= total) {
          setAllLoaded(true);
        } else {
          loadRemainingPages(firstRows, total).catch((error) => {
            console.error("Gagal memuat seluruh peserta:", error);
            if (!cancelled && mountedRef.current) {
              setLoadError(
                error instanceof Error
                  ? error.message
                  : "Gagal memuat peserta berikutnya."
              );
            }
          });
        }
      } catch (error) {
        console.error("Gagal load data rekap:", error);
        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Gagal memuat data rekap."
          );
          setLoading(false);
        }
      }
    };

    fetchInitialData();

    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, [eventId, loadRemainingPages]);

  const ensureAllParticipantsLoaded = async (): Promise<Participant[]> => {
    if (allLoaded && pesertaRef.current.length === totalPeserta) {
      return pesertaRef.current;
    }

    if (loadingPromiseRef.current) {
      return await loadingPromiseRef.current;
    }

    if (pesertaRef.current.length >= totalPeserta) {
      return pesertaRef.current;
    }

    throw new Error(
      loadError || "Data peserta masih disiapkan. Silakan tunggu sampai pemuatan dimulai atau coba kembali."
    );
  };

  const handleDownloadPDF = async () => {
    try {
      setPdfPreparing(true);

      // PDF hanya dibuat setelah seluruh peserta dan tanda tangan siap.
      const rowsForPDF = await ensureAllParticipantsLoaded();

      if (rowsForPDF.length !== totalPeserta) {
        throw new Error("Jumlah peserta belum lengkap untuk membuat PDF.");
      }

      const dataPimpinan = rowsForPDF.find(
        (p) => p.participant_name === pimpinanName
      );
      const dataSekretaris = rowsForPDF.find(
        (p) => p.participant_name === sekretarisName
      );

      const doc = new jsPDF({
        orientation: "p",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      const tableRowsForPDF: Participant[] = [...rowsForPDF];

      if (tableRowsForPDF.length < 12) {
        const diff = 12 - tableRowsForPDF.length;
        for (let i = 0; i < diff; i += 1) {
          tableRowsForPDF.push({
            id: `placeholder-${i}`,
            participant_name: "",
            division: "",
            time: "",
            signature: null,
            isPlaceholder: true,
          });
        }
      }

      // Bungkus judul panjang agar tetap berada di dalam lebar halaman A4.
      const reportTitle = (
        eventInfo?.title || "JUDUL KEGIATAN"
      ).toUpperCase();
      const titleLines = doc.splitTextToSize(reportTitle, 165);
      const titleLineHeight = 5;
      const extraTitleHeight = Math.max(0, titleLines.length - 1) * titleLineHeight;
      const headerRuleY = 32 + extraTitleHeight;
      const tableStartY = 62 + extraTitleHeight;

      autoTable(doc, {
        startY: tableStartY,
        showHead: "firstPage",
        rowPageBreak: "avoid",
        margin: { top: 20, left: 20, right: 20, bottom: 20 },
        head: [["NO", "NAMA LENGKAP", "JABATAN / INSTANSI", "TANDA TANGAN"]],
        body: tableRowsForPDF.map((p, i) => [
          p.isPlaceholder ? "" : `${i + 1}.`,
          p.isPlaceholder ? "" : p.participant_name?.toUpperCase() || "",
          p.isPlaceholder ? "" : p.division?.toUpperCase() || "-",
          "",
        ]),
        theme: "grid",
        headStyles: {
          fillColor: [255, 255, 255],
          textColor: [0, 0, 0],
          font: "times",
          fontStyle: "bold",
          halign: "center",
          lineWidth: 0.1,
          lineColor: [0, 0, 0],
        },
        styles: {
          font: "times",
          lineWidth: 0.1,
          lineColor: [0, 0, 0],
          textColor: [0, 0, 0],
          fontSize: 10,
          cellPadding: 2.5,
          valign: "middle",
        },
        columnStyles: {
          0: { cellWidth: 10, halign: "center" },
          1: { cellWidth: 65 },
          2: { cellWidth: 65 },
          3: { cellWidth: 35, minCellHeight: 14 },
        },
        didDrawPage: (data) => {
          if (data.pageNumber === 1) {
            doc.setFont("times", "bold");
            doc.setFontSize(14);
            doc.text("DAFTAR HADIR PERTEMUAN", 105, 20, {
              align: "center",
            });
            doc.setFontSize(12);
            doc.text(titleLines, 105, 27, {
              align: "center",
              lineHeightFactor: 1.15,
            });

            // Garis kop ikut turun sesuai jumlah baris judul.
            doc.setLineWidth(0.5);
            doc.line(20, headerRuleY, 190, headerRuleY);
            doc.setLineWidth(0.1);
            doc.line(20, headerRuleY + 1, 190, headerRuleY + 1);

            doc.setFont("helvetica", "normal");
            doc.setFontSize(12);

            const rawDate = eventInfo?.dateRaw || "";
            const formattedDate = rawDate
              ? new Date(`${rawDate}T00:00:00`).toLocaleDateString(
                  "id-ID",
                  {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  }
                )
              : "-";

            const labelX = 20;
            const colonX = 49;
            const valueX = 53;

            const infoRows = [
              ["Hari / Tanggal", formattedDate],
              ["Waktu", `${eventInfo?.time || "-"} WIB s/d Selesai`],
              ["Tempat", eventInfo?.location || "-"],
            ];

            infoRows.forEach(([label, value], index) => {
              const y = headerRuleY + 10 + index * 7;
              doc.text(label, labelX, y);
              doc.text(":", colonX, y);
              doc.text(value, valueX, y);
            });
          }
        },
        didDrawCell: (data) => {
          if (data.section === "body" && data.column.index === 3) {
            const rowIndex = data.row.index;
            const participant = tableRowsForPDF[rowIndex];

            if (participant && !participant.isPlaceholder) {
              // Nomor peserta dicetak pada kolom tanda tangan.
              doc.setFont("times", "normal");
              doc.setFontSize(7);
              doc.setTextColor(0, 0, 0);
              doc.text(`${rowIndex + 1}.`, data.cell.x + 1.5, data.cell.y + 3.5);
            }

            if (
              participant &&
              !participant.isPlaceholder &&
              participant.signature
            ) {
              try {
                const imgW = 16;
                const imgH = 8;
                const xPos =
                  data.cell.x + (data.cell.width - imgW) / 2;
                const yPos =
                  data.cell.y + (data.cell.height - imgH) / 2;

                // Nomor peserta juga dicetak di kolom tanda tangan,
                // mengikuti penomoran baris pada tabel.
                doc.setFont("times", "normal");
                doc.setFontSize(7);
                doc.setTextColor(0, 0, 0);
                doc.text(`${rowIndex + 1}.`, data.cell.x + 1.5, data.cell.y + 3.5);

                doc.addImage(
                  participant.signature,
                  "PNG",
                  xPos,
                  yPos,
                  imgW,
                  imgH,
                  undefined,
                  "FAST"
                );
              } catch (error) {
                console.error("Gagal menambahkan tanda tangan PDF:", error);
              }
            }
          }
        },
      });

      const finalY = (doc as any).lastAutoTable.finalY;
      const pageHeight = doc.internal.pageSize.getHeight();
      const marginBottom = 15;
      const paddingTabelKeTtd = 10;
      const areaTtdHeight = 35;
      const sisaRuang = pageHeight - finalY - marginBottom;

      let currentY: number;

      if (sisaRuang > areaTtdHeight) {
        currentY = finalY + paddingTabelKeTtd;
      } else {
        doc.addPage();
        currentY = 25;
      }

      const sigW = 25;
      const sigH = 12;
      const gapTeksKeTtd = 10;
      const gapTtdKeNama = 18;

      doc.setFont("times", "normal");
      doc.setFontSize(10);

      doc.text("Mengetahui,", 50, currentY, { align: "center" });
      doc.text("Pimpinan Rapat,", 50, currentY + 5, {
        align: "center",
      });

      if (dataPimpinan?.signature) {
        try {
          doc.addImage(
            dataPimpinan.signature,
            "PNG",
            50 - sigW / 2,
            currentY + gapTeksKeTtd,
            sigW,
            sigH,
            undefined,
            "FAST"
          );
        } catch (error) {
          console.error("Gagal menambahkan tanda tangan pimpinan:", error);
        }
      }

      doc.setFont("times", "bold");
      doc.text(
        `( ${pimpinanName?.toUpperCase() || "...................."} )`,
        50,
        currentY + gapTeksKeTtd + gapTtdKeNama,
        { align: "center" }
      );

      doc.setFont("times", "normal");
      doc.text("Dicatat Oleh,", 155, currentY, { align: "center" });
      doc.text("Notulis,", 155, currentY + 5, { align: "center" });

      if (dataSekretaris?.signature) {
        try {
          doc.addImage(
            dataSekretaris.signature,
            "PNG",
            155 - sigW / 2,
            currentY + gapTeksKeTtd,
            sigW,
            sigH,
            undefined,
            "FAST"
          );
        } catch (error) {
          console.error("Gagal menambahkan tanda tangan notulis:", error);
        }
      }

      doc.setFont("times", "bold");
      doc.text(
        `( ${sekretarisName?.toUpperCase() || "...................."} )`,
        155,
        currentY + gapTeksKeTtd + gapTtdKeNama,
        { align: "center" }
      );

      const dateStr = new Date()
        .toISOString()
        .split("T")[0]
        .replace(/-/g, "");
      const cleanTitle =
        eventInfo?.title?.replace(/\s+/g, "_") || "Rapat";

      doc.save(`Presensi_${cleanTitle}_${dateStr}.pdf`);
    } catch (error) {
      console.error("Gagal membuat PDF:", error);
      alert(
        error instanceof Error
          ? error.message
          : "Gagal memproses file PDF."
      );
    } finally {
      setPdfPreparing(false);
    }
  };

  const selectedPimpinan = peserta.find(
    (p) => p.participant_name === pimpinanName
  );
  const selectedSekretaris = peserta.find(
    (p) => p.participant_name === sekretarisName
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0f172a] flex items-center justify-center text-white font-bold">
        Loading...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-200">
      {/* Header Bar */}
      <div className="bg-[#1e293b]/50 border-b border-slate-700/50 sticky top-0 z-10 backdrop-blur-md print:hidden">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <button
            onClick={handleBack}
            className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors font-medium"
          >
            <ChevronLeft size={20} />
            Kembali
          </button>

          <div className="flex items-center gap-3">
            <button
              onClick={handleDownloadPDF}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 shadow-lg transition-all"
            >
              <Download size={18} />
              {pdfPreparing ? "Menyiapkan PDF..." : "Simpan PDF"}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Kontrol Panel */}
        <div className="lg:col-span-4 space-y-6 print:hidden">
          <div className="bg-[#1e293b] p-6 rounded-2xl border border-slate-700 shadow-xl">
            <div className="flex items-center gap-3 mb-6 text-blue-400">
              <FileText size={24} />
              <h3 className="font-bold text-lg text-white">
                Pengaturan Rekap
              </h3>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Pimpinan Rapat
                </label>
                <div className="relative">
                  <User
                    className="absolute left-3 top-2.5 text-slate-500"
                    size={18}
                  />
                  <select
                    value={pimpinanName}
                    onChange={(e) => setPimpinanName(e.target.value)}
                    className="w-full bg-[#0f172a] border border-slate-700 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none appearance-none cursor-pointer"
                  >
                    <option value="">-- Pilih Pimpinan --</option>
                    {peserta.map((p) => (
                      <option key={p.id} value={p.participant_name}>
                        {p.participant_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Notulis / Sekretaris
                </label>
                <div className="relative">
                  <User
                    className="absolute left-3 top-2.5 text-slate-500"
                    size={18}
                  />
                  <select
                    value={sekretarisName}
                    onChange={(e) => setSekretarisName(e.target.value)}
                    className="w-full bg-[#0f172a] border border-slate-700 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none appearance-none cursor-pointer"
                  >
                    <option value="">-- Pilih Sekretaris --</option>
                    {peserta.map((p) => (
                      <option key={p.id} value={p.participant_name}>
                        {p.participant_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="mt-8 p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl">
              <p className="text-xs text-blue-300 leading-relaxed">
                Nama yang dipilih akan muncul secara otomatis pada bagian
                tanda tangan di bawah dokumen PDF dan Preview.
              </p>
            </div>

            <div className="mt-4 text-xs text-slate-400" aria-live="polite">
              {allLoaded
                ? `Seluruh ${totalPeserta} peserta dan tanda tangan sudah dimuat.`
                : `Memuat peserta: ${loadedCount} dari ${totalPeserta || "..."} peserta.`}
              {loadError && (
                <p className="mt-2 text-amber-300">{loadError}</p>
              )}
            </div>
          </div>
        </div>

        {/* Preview Dokumen */}
        <div className="lg:col-span-8 flex justify-center overflow-x-auto">
          <div className="w-[210mm] bg-white p-[1.5cm] shadow-2xl min-h-[297mm] text-black font-serif origin-top scale-[0.9] md:scale-100 rounded-sm">
            {/* Kop Surat */}
            <div className="text-center border-b-[3px] border-double border-black pb-4 mb-8">
              <h1 className="text-xl font-bold uppercase">
                Daftar Hadir Pertemuan
              </h1>
              <h2 className="text-lg font-bold uppercase leading-tight">
                {eventInfo?.title || "Judul Rapat"}
              </h2>
            </div>

            {/* Info Rapat */}
            <div
              className="mb-6 space-y-1 text-[14px] font-serif font-normal"
              style={{
                fontVariantNumeric: "lining-nums tabular-nums",
                fontFeatureSettings: '"lnum" 1, "onum" 0, "tnum" 1',
              }}
            >
              <div className="grid grid-cols-[100px_10px_1fr]">
                <span>Hari / Tanggal</span>
                <span>:</span>
                <span>
                  {eventInfo?.dateRaw
                    ? new Date(
                        `${eventInfo.dateRaw}T00:00:00`
                      ).toLocaleDateString("id-ID", {
                        day: "2-digit",
                        month: "long",
                        year: "numeric",
                      })
                    : "-"}
                </span>

                <span>Waktu</span>
                <span>:</span>
                <span>{eventInfo?.time || "-"} WIB s/d Selesai</span>

                <span>Tempat</span>
                <span>:</span>
                <span>{eventInfo?.location || "-"}</span>
              </div>
            </div>

            {/* Tabel */}
            <table
              className="w-full table-fixed border-collapse border-[0.5px] border-black text-[12px]"
              style={{ tableLayout: "fixed" }}
            >
              <colgroup>
                <col style={{ width: "7%" }} />
                <col style={{ width: "34%" }} />
                <col style={{ width: "39%" }} />
                <col style={{ width: "20%" }} />
              </colgroup>
              <thead>
                <tr>
                  <th className="border-[0.5px] border-black p-2 w-10 text-center uppercase">
                    No
                  </th>
                  <th className="border-[0.5px] border-black p-2 text-left uppercase">
                    Nama Lengkap
                  </th>
                  <th className="border-[0.5px] border-black p-2 text-left uppercase">
                    Jabatan / Instansi
                  </th>
                  <th className="border-[0.5px] border-black p-2 w-32 text-center uppercase">
                    Tanda Tangan
                  </th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const displayRows = [...peserta];
                  while (displayRows.length < 12) {
                    displayRows.push({
                      id: `placeholder-${displayRows.length}`,
                      participant_name: "",
                      division: "",
                      time: "",
                      signature: null,
                      isPlaceholder: true,
                    });
                  }

                  return displayRows.map((p, i) => (
                    <tr key={p.id || i} className="h-12">
                      <td className="border-[0.5px] border-black text-center">
                        {i + 1}
                      </td>
                      <td className="border-[0.5px] border-black px-3 font-bold uppercase break-words">
                        {p.isPlaceholder ? "" : p.participant_name}
                      </td>
                      <td className="border-[0.5px] border-black px-3 break-words">
                        {p.isPlaceholder ? "" : p.division || "-"}
                      </td>
                      <td className="border-[0.5px] border-black p-1 relative">
                        <span className="absolute top-0.5 left-0.5 text-[8px] text-black">
                          {i + 1}.
                        </span>
                        {!p.isPlaceholder && p.signature && (
                          <img
                            src={p.signature}
                            className="block h-9 w-full object-contain mix-blend-multiply"
                            alt={`Tanda tangan ${p.participant_name}`}
                          />
                        )}
                      </td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>

            {/* Tanda Tangan Pimpinan dan Notulis */}
            <div className="mt-12 grid grid-cols-2 text-center text-[13px]">
              <div className="flex flex-col items-center">
                <p className="font-bold">
                  Mengetahui,
                  <br />
                  Pimpinan Rapat
                </p>
                <div className="h-16 flex items-center justify-center">
                  {selectedPimpinan?.signature && (
                    <img
                      src={selectedPimpinan.signature}
                      className="h-14 object-contain mix-blend-multiply"
                      alt="Tanda tangan pimpinan"
                    />
                  )}
                </div>
                <p className="font-bold uppercase border-b border-black inline-block px-2">
                  {pimpinanName || "........................................"}
                </p>
              </div>

              <div className="flex flex-col items-center">
                <p className="font-bold">
                  Dicatat Oleh,
                  <br />
                  Notulis
                </p>
                <div className="h-16 flex items-center justify-center">
                  {selectedSekretaris?.signature && (
                    <img
                      src={selectedSekretaris.signature}
                      className="h-14 object-contain mix-blend-multiply"
                      alt="Tanda tangan notulis"
                    />
                  )}
                </div>
                <p className="font-bold uppercase border-b border-black inline-block px-2">
                  {sekretarisName || "........................................"}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal progres saat PDF menunggu seluruh peserta dan tanda tangan */}
      {pdfPreparing && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm print:hidden">
          <div
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#1e293b] p-6 text-white shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pdf-loading-title"
            aria-live="polite"
          >
            <div className="mb-4 flex items-center gap-3">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-600 border-t-blue-500" />
              <div>
                <h2 id="pdf-loading-title" className="text-lg font-bold">
                  Menyiapkan PDF
                </h2>
                <p className="text-sm text-slate-300">
                  Mohon tunggu, data peserta dan tanda tangan sedang disiapkan.
                </p>
              </div>
            </div>

            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="text-slate-300">Progres pemuatan data</span>
              <strong className="tabular-nums">
                {Math.min(loadedCount, totalPeserta)} / {totalPeserta}
              </strong>
            </div>
            <div
              className="h-3 w-full overflow-hidden rounded-full bg-slate-700"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={totalPeserta || 1}
              aria-valuenow={Math.min(loadedCount, totalPeserta)}
            >
              <div
                className="h-full rounded-full bg-blue-500 transition-all duration-300"
                style={{
                  width: `${totalPeserta > 0 ? Math.min(100, (loadedCount / totalPeserta) * 100) : 0}%`,
                }}
              />
            </div>
            <p className="mt-3 text-center text-xs text-slate-400">
              {allLoaded
                ? "Semua data siap. PDF sedang dibuat..."
                : `Data yang sudah siap: ${loadedCount} dari ${totalPeserta} peserta.`}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
