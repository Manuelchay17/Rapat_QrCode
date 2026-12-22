
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const startTime = performance.now();

  try {
    const { id: eventId } = await params;
    const { searchParams } = new URL(req.url);

    const rawIds = searchParams.getAll("id");

    // Maksimal 100 peserta dalam satu request.
    if (rawIds.length === 0 || rawIds.length > 100) {
      return NextResponse.json(
        { message: "ID peserta harus berjumlah 1 sampai 100" },
        { status: 400 }
      );
    }

    const ids = [...new Set(rawIds.map(Number))];

    if (ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
      return NextResponse.json(
        { message: "ID peserta tidak valid" },
        { status: 400 }
      );
    }

    const peserta = await prisma.absensi.findMany({
      where: {
        id: { in: ids },
        rapat_id: eventId,
        status: "present",
      },
      select: {
        id: true,
        signature_at_event: true,
      },
    });

    const duration = Math.round(performance.now() - startTime);

    console.log("[SIGNATURE BATCH]", {
      eventId,
      requested: ids.length,
      returned: peserta.length,
      durationMs: duration,
    });

    return NextResponse.json(
      {
        signatures: peserta.map((p) => ({
          id: String(p.id),
          signature: p.signature_at_event || null,
        })),
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (error) {
    console.error("SIGNATURE API ERROR:", error);

    return NextResponse.json(
      { message: "Gagal mengambil tanda tangan" },
      { status: 500 }
    );
  }
}
