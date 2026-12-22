
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: eventId } = await params;

    const start = performance.now();

    const participants = await prisma.absensi.findMany({
      where: {
        rapat_id: eventId,
      },
      select: {
        id: true,
        participant_name: true,
        division: true,
        status: true,
        check_in_time: true,
      },
      orderBy: {
        id: "desc",
      },
    });

    const queryTime = performance.now() - start;

    console.log(
      `[PARTICIPANTS] Event: ${eventId}, Rows: ${participants.length}, Query: ${queryTime.toFixed(2)} ms`
    );

    const formattedData = participants.map((p) => ({
      name: p.participant_name,
      division: p.division || "-",
      status: p.status,
      time: p.check_in_time || "-",
    }));

    return NextResponse.json(formattedData, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });

  } catch (error: unknown) {
    console.error("Error Fetching Participants:", error);

    const message =
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan internal";

    return NextResponse.json(
      { message: "Gagal: " + message },
      { status: 500 }
    );
  }
}
