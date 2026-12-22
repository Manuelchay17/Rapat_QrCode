
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: eventId } = await params;
    const { searchParams } = new URL(req.url);

    const rawIds = searchParams.getAll("id");

    if (rawIds.length === 0 || rawIds.length > 15) {
      return NextResponse.json(
        { message: "ID peserta harus berjumlah 1 sampai 15" },
        { status: 400 }
      );
    }

    // Konversi ID dari String menjadi Integer.
    const ids = rawIds.map(Number);

    // Validasi agar tidak menerima ID yang tidak valid.
    if (ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
      return NextResponse.json(
        { message: "ID peserta tidak valid" },
        { status: 400 }
      );
    }

    const peserta = await prisma.absensi.findMany({
      where: {
        id: {
          in: ids,
        },
        rapat_id: eventId,
        status: "present",
      },
      select: {
        id: true,
        signature_at_event: true,
      },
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
