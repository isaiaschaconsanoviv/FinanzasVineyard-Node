import { NextResponse, after } from 'next/server';
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { PrismaClient } from '@prisma/client';
import { notificar, formatearMXN } from '@/lib/push';

const prisma = new PrismaClient();

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    if ((session.user as any)?.rol === "READONLY") {
      return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 });
    }

    const data = await req.json();
    if (!data.proyectoId || !data.persona) {
      return NextResponse.json({ error: 'Faltan datos requeridos' }, { status: 400 });
    }

    const promesa = await prisma.promesa.create({
      data: {
        proyectoId: data.proyectoId,
        persona: data.persona.trim(),
        cantidadMXN: data.cantidadMXN ? parseFloat(data.cantidadMXN) : 0,
        cantidadUSD: data.cantidadUSD ? parseFloat(data.cantidadUSD) : 0,
        fechaLimite: data.fechaLimite ? new Date(data.fechaLimite) : null,
        notas: data.notas || null
      },
      include: { proyecto: { select: { nombre: true } } }
    });

    const montos = [
      promesa.cantidadMXN > 0 ? formatearMXN(promesa.cantidadMXN) : null,
      promesa.cantidadUSD > 0 ? `$${promesa.cantidadUSD.toFixed(2)} USD` : null,
    ].filter(Boolean).join(' + ');

    after(() =>
      notificar('promesas', {
        title: `🎯 Nueva promesa · ${promesa.proyecto.nombre}`,
        body: `${promesa.persona}${montos ? ` prometió ${montos}` : ' registró una promesa'}`,
        url: `/promesas/proyectos/${promesa.proyectoId}`,
      })
    );

    return NextResponse.json(promesa);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
