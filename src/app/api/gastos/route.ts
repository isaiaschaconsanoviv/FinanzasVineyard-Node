import { NextResponse, after } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { PrismaClient } from "@prisma/client";
import { validarFechaCorte, sincronizarIngresoMongo } from "@/lib/balances";
import { notificar, formatearMXN } from "@/lib/push";

const prisma = new PrismaClient();

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const gastos = await prisma.gasto.findMany({
      orderBy: { fecha: 'desc' }
    });

    return NextResponse.json(gastos);
  } catch (error) {
    return NextResponse.json({ error: "Error al obtener gastos" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || (session.user as any)?.rol === "READONLY") {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const body = await req.json();
    const { fecha, cuenta, concepto, importe, elaboradoPor, entradaId, comprobantes, pagado, metodo } = body;

    const nombreUsuario = elaboradoPor || (session.user as any)?.name || "Administrador";

    if (!cuenta || !concepto || importe === undefined) {
      return NextResponse.json({ error: "Faltan datos obligatorios" }, { status: 400 });
    }

    let parsedDate = new Date();
    if (fecha) {
      if (fecha.includes('T')) {
        parsedDate = new Date(fecha);
      } else {
        const timePart = new Date().toISOString().split('T')[1];
        parsedDate = new Date(`${fecha}T${timePart}`);
      }
    }

    try {
      await validarFechaCorte(prisma, parsedDate);
    } catch (e: any) {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }

    const nuevoGasto = await prisma.gasto.create({
      data: {
        fecha: parsedDate,
        cuenta,
        concepto,
        importe: parseFloat(importe),
        elaboradoPor: nombreUsuario,
        comprobantes: comprobantes || [],
        pagado: pagado !== undefined ? Boolean(pagado) : true,
        metodo: metodo === 'BANCO' ? 'BANCO' : 'EFECTIVO',
        ...(entradaId ? { entradaId } : {})
      }
    });

    if (entradaId) {
      await sincronizarIngresoMongo(prisma, entradaId);
    }

    after(() =>
      notificar("gastos", {
        title: `💸 Nuevo gasto: ${formatearMXN(nuevoGasto.importe)}`,
        body: `${nuevoGasto.concepto} (${nuevoGasto.cuenta})${nuevoGasto.pagado ? "" : " · Pendiente de pago"}
Registrado por ${nuevoGasto.elaboradoPor}`,
        url: entradaId ? `/entradas/${entradaId}` : "/gastos",
      })
    );

    return NextResponse.json(nuevoGasto, { status: 201 });
  } catch (error: any) {
    console.error("Error Gasto:", error);
    return NextResponse.json({ error: error.message || "Error al registrar el gasto" }, { status: 500 });
  }
}
