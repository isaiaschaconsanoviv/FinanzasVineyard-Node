import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { PrismaClient } from "@prisma/client";
import { TIPOS_NOTIFICACION } from "@/lib/tiposNotificacion";

const prisma = new PrismaClient();

const PREFERENCIAS_DEFAULT = Object.fromEntries(TIPOS_NOTIFICACION.map((t) => [t.clave, true]));

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const usuario = await prisma.usuario.findUnique({
      where: { id: (session.user as any).id },
      select: { preferenciasNotif: true, _count: { select: { suscripcionesPush: true } } },
    });

    return NextResponse.json({
      preferencias: { ...PREFERENCIAS_DEFAULT, ...(usuario?.preferenciasNotif || {}) },
      dispositivos: usuario?._count.suscripcionesPush || 0,
    });
  } catch (error) {
    return NextResponse.json({ error: "Error al obtener preferencias" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const body = await req.json();
    const preferencias = Object.fromEntries(
      TIPOS_NOTIFICACION.map((t) => [t.clave, body[t.clave] !== false])
    ) as { entradas: boolean; gastos: boolean; promesas: boolean; aportaciones: boolean };

    await prisma.usuario.update({
      where: { id: (session.user as any).id },
      data: { preferenciasNotif: { set: preferencias } },
    });

    return NextResponse.json({ preferencias });
  } catch (error) {
    return NextResponse.json({ error: "Error al guardar preferencias" }, { status: 500 });
  }
}
