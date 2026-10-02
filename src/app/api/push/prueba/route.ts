import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { notificarUsuario } from "@/lib/push";

export async function POST() {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const enviadas = await notificarUsuario((session.user as any).id, {
      title: "Notificación de prueba",
      body: "¡Las notificaciones de Finanzas La Viña están funcionando!",
      url: "/notificaciones",
      tag: "prueba",
    });

    if (enviadas === 0) {
      return NextResponse.json({ error: "No tienes dispositivos suscritos" }, { status: 400 });
    }

    return NextResponse.json({ enviadas });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Error al enviar la prueba" }, { status: 500 });
  }
}
