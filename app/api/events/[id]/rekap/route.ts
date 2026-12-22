
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

const PAGE_SIZE = 15;

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const startTime = performance.now();

  try {
    const { id } = await params;
    const { searchParams } = new URL(req.url);

    const requestedPage = Number(searchParams.get("page") || 1);

    const page =
      Number.isInteger(requestedPage) && requestedPage > 0
        ? requestedPage
        : 1;

    const where = {
      rapat_id: id,
      status: "present",
    };

    const [event, totalPeserta, absensi] = await Promise.all([
      prisma.event.findUnique({
        where: { id },
        select: {
          id: true,
          title: true,
          rapat_type: true,
          description: true,
          location: true,
          dateRaw: true,
          time: true,
          endTime: true,
          isManualOpen: true,
        },
      }),

      prisma.absensi.count({ where }),

      prisma.absensi.findMany({
        where,
        select: {
          id: true,
          participant_name: true,
          division: true,
          check_in_time: true,
          signature_at_event: true,
        },
        orderBy: [
          { check_in_time: "asc" },
          { id: "asc" },
        ],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
    ]);

    if (!event) {
      return NextResponse.json(
        { message: "Event tidak ditemukan" },
        { status: 404 }
      );
    }

    const peserta = absensi.map((p) => {
      let displayTime = "-";

      if (p.check_in_time) {
        const dateObj = new Date(p.check_in_time);

        if (!isNaN(dateObj.getTime())) {
          displayTime = dateObj
            .toLocaleTimeString("id-ID", {
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
              timeZone: "Asia/Jakarta",
            })
            .replace(":", ".");
        } else {
          displayTime = p.check_in_time;
        }
      }

      return {
        id: p.id,
        participant_name: p.participant_name,
        division: p.division || "-",
        time: displayTime,
        signature: p.signature_at_event || null,
      };
    });

    const duration = Math.round(performance.now() - startTime);

    console.log("[REKAP API]", {
      eventId: id,
      page,
      rows: peserta.length,
      totalPeserta,
      durationMs: duration,
    });

    return NextResponse.json(
      {
        event: {
          ...event,
          dateRaw: event.dateRaw || "-",
        },
        peserta,
        pagination: {
          page,
          limit: PAGE_SIZE,
          total: totalPeserta,
          totalPages: Math.ceil(totalPeserta / PAGE_SIZE),
          hasMore: page * PAGE_SIZE < totalPeserta,
        },
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );

  } catch (error) {
    console.error("REKAP API ERROR:", error);

    return NextResponse.json(
      { message: "Gagal mengambil data rekap" },
      { status: 500 }
    );
  }
}
