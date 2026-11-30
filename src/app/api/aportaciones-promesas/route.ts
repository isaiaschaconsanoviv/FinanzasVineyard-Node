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
    if (!data.promesaId || !data.cantidad || !data.moneda) {
      return NextResponse.json({ error: 'Faltan datos requeridos' }, { status: 400 });
    }

    const aportacion = await prisma.aportacionPromesa.create({
      data: {
        promesaId: data.promesaId,
        cantidad: parseFloat(data.cantidad),
        moneda: data.moneda, // "MXN" o "USD"
        fecha: data.fecha ? new Date(data.fecha) : new Date(),
        entradaId: data.entradaId || null,
        comprobante: data.comprobante || null,
        metodo: data.metodo === 'BANCO' ? 'BANCO' : 'EFECTIVO'
      },
      include: { promesa: { select: { persona: true, proyectoId: true, proyecto: { select: { nombre: true } } } } }
    });

    const monto = aportacion.moneda === 'USD' ? `$${aportacion.cantidad.toFixed(2)} USD` : formatearMXN(aportacion.cantidad);

    after(() =>
      notificar('aportaciones', {
        title: `🙌 Nueva aportación · ${aportacion.promesa.proyecto.nombre}`,
        body: `${aportacion.promesa.persona} aportó ${monto} a su promesa`,
        url: `/promesas/proyectos/${aportacion.promesa.proyectoId}`,
      })
    );

    return NextResponse.json(aportacion);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
