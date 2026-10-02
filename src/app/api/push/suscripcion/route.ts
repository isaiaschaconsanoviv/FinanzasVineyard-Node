import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const { endpoint, keys } = await req.json();
    if (!endpoint || !keys?.p256dh || !keys?.auth) {
      return NextResponse.json({ error: "Suscripción inválida" }, { status: 400 });
    }

    const usuarioId = (session.user as any).id;
    const userAgent = req.headers.get("user-agent");

    // Si el endpoint ya existía (p. ej. otro usuario en el mismo navegador), se reasigna
    await prisma.suscripcionPush.upsert({
      where: { endpoint },
      update: { usuarioId, p256dh: keys.p256dh, auth: keys.auth, userAgent },
      create: { usuarioId, endpoint, p256dh: keys.p256dh, auth: keys.auth, userAgent },
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error("Error al guardar suscripción push:", error);
    return NextResponse.json({ error: "Error al guardar la suscripción" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const { endpoint } = await req.json();
    if (!endpoint) return NextResponse.json({ error: "Falta el endpoint" }, { status: 400 });

    await prisma.suscripcionPush.deleteMany({
      where: { endpoint, usuarioId: (session.user as any).id },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: "Error al eliminar la suscripción" }, { status: 500 });
  }
}
