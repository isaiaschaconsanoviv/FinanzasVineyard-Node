import { NextResponse, after } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { PrismaClient } from "@prisma/client";
import { calcularDistribucion } from "@/lib/balances";
import { notificar, formatearMXN } from "@/lib/push";

const prisma = new PrismaClient();

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  try {
    const params = await props.params;
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    if ((session.user as any)?.rol === "READONLY") {
      return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 });
    }

    const entrada = await prisma.entrada.findUnique({
      where: { id: params.id },
      include: { registros: true, gastos: true },
    });
    if (!entrada) return NextResponse.json({ error: "Entrada no encontrada" }, { status: 404 });
    if (entrada.registros.length === 0) {
      return NextResponse.json({ error: "La entrada no tiene registros" }, { status: 400 });
    }

    const confirmadaPor = (session.user as any)?.nombre || session.user?.name || "Usuario";
    const actualizada = await prisma.entrada.update({
      where: { id: params.id },
      data: { confirmadaEn: new Date(), confirmadaPor },
    });

    const toMXN = (importe: number, moneda: string) => (moneda === "USD" ? importe * entrada.tipoCambio : importe);
    const totalBase = entrada.registros.reduce(
      (sum, r) => sum + toMXN(r.diezmo, r.monedaDiezmo) + toMXN(r.ofrenda, r.monedaOfrenda),
      0
    );
    const totalGastos = entrada.gastos.reduce((sum, g) => sum + g.importe, 0);
    const dist = await calcularDistribucion(entrada);
    const fecha = entrada.fecha.toLocaleDateString("es-MX", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });

    const lineas = [`Diezmos y ofrendas: ${formatearMXN(totalBase)}`];
    if (totalGastos > 0) lineas.push(`Gastos: -${formatearMXN(totalGastos)}`);
    lineas.push(`Ingreso neto: ${formatearMXN(dist.Ingreso)}`);
    lineas.push(`Confirmada por ${confirmadaPor}`);

    after(() =>
      notificar("entradas", {
        title: `✅ Entrada confirmada · ${fecha}`,
        body: lineas.join("\n"),
        url: `/entradas/${entrada.id}`,
      })
    );

    return NextResponse.json(actualizada);
  } catch (error) {
    console.error("Error al confirmar entrada:", error);
    return NextResponse.json({ error: "Error al confirmar la entrada" }, { status: 500 });
  }
}
