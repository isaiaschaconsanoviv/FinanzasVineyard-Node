import webpush from "web-push";
import { PrismaClient } from "@prisma/client";
import type { TipoNotificacion } from "./tiposNotificacion";

const prisma = new PrismaClient();

export interface PayloadNotificacion {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

let vapidConfigurado = false;

function configurarVapid() {
  if (vapidConfigurado) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    console.warn("Push: faltan NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY, no se envían notificaciones.");
    return false;
  }
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@localhost", publicKey, privateKey);
  vapidConfigurado = true;
  return true;
}

export function formatearMXN(monto: number) {
  return monto.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
}

async function enviarASuscripciones(
  suscripciones: { id: string; endpoint: string; p256dh: string; auth: string }[],
  payload: PayloadNotificacion
) {
  const mensaje = JSON.stringify(payload);
  const expiradas: string[] = [];

  await Promise.all(
    suscripciones.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, mensaje);
      } catch (error: any) {
        // 404/410: el navegador revocó la suscripción, se elimina
        if (error?.statusCode === 404 || error?.statusCode === 410) {
          expiradas.push(s.id);
        } else {
          console.error("Push: error al enviar notificación:", error?.statusCode, error?.body || error);
        }
      }
    })
  );

  if (expiradas.length > 0) {
    await prisma.suscripcionPush.deleteMany({ where: { id: { in: expiradas } } });
  }

  return suscripciones.length - expiradas.length;
}

/**
 * Envía una notificación a todos los usuarios activos que tengan habilitado el tipo indicado.
 * Si el usuario nunca guardó preferencias, se consideran todas habilitadas.
 * Nunca lanza excepción para no afectar la operación que la dispara.
 */
export async function notificar(tipo: TipoNotificacion, payload: PayloadNotificacion) {
  try {
    if (!configurarVapid()) return;

    const usuarios = await prisma.usuario.findMany({
      where: { activo: true, suscripcionesPush: { some: {} } },
      select: { preferenciasNotif: true, suscripcionesPush: true },
    });

    const suscripciones = usuarios
      .filter((u) => !u.preferenciasNotif || u.preferenciasNotif[tipo] !== false)
      .flatMap((u) => u.suscripcionesPush);

    if (suscripciones.length === 0) return;

    await enviarASuscripciones(suscripciones, payload);
  } catch (error) {
    console.error(`Push: error al notificar "${tipo}":`, error);
  }
}

/** Envía una notificación de prueba solo a los dispositivos del usuario indicado. */
export async function notificarUsuario(usuarioId: string, payload: PayloadNotificacion) {
  if (!configurarVapid()) throw new Error("Las llaves VAPID no están configuradas en el servidor");
  const suscripciones = await prisma.suscripcionPush.findMany({ where: { usuarioId } });
  return enviarASuscripciones(suscripciones, payload);
}
