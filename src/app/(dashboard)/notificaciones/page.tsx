"use client";

import { useState, useEffect } from "react";
import { Bell, BellOff, Send, Smartphone, Share } from "lucide-react";
import { TIPOS_NOTIFICACION, TipoNotificacion } from "@/lib/tiposNotificacion";

type EstadoDispositivo = "cargando" | "no-soportado" | "ios-sin-instalar" | "bloqueado" | "activo" | "inactivo";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function detectarDispositivo(): Promise<{ estado: EstadoDispositivo; suscripcion: PushSubscription | null }> {
  const esIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const instalada = window.matchMedia("(display-mode: standalone)").matches;

  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    // En iOS el push solo existe cuando la app está instalada en la pantalla de inicio
    return { estado: esIOS && !instalada ? "ios-sin-instalar" : "no-soportado", suscripcion: null };
  }

  try {
    const registro = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
    const suscripcion = await registro.pushManager.getSubscription();
    if (suscripcion) return { estado: "activo", suscripcion };
    return { estado: Notification.permission === "denied" ? "bloqueado" : "inactivo", suscripcion: null };
  } catch (e) {
    console.error(e);
    return { estado: "no-soportado", suscripcion: null };
  }
}

export default function NotificacionesPage() {
  const [estado, setEstado] = useState<EstadoDispositivo>("cargando");
  const [suscripcion, setSuscripcion] = useState<PushSubscription | null>(null);
  const [preferencias, setPreferencias] = useState<Record<TipoNotificacion, boolean> | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  useEffect(() => {
    detectarDispositivo().then(({ estado, suscripcion }) => {
      setSuscripcion(suscripcion);
      setEstado(estado);
    });
    fetch("/api/push/preferencias")
      .then((res) => res.json())
      .then((data) => data.preferencias && setPreferencias(data.preferencias))
      .catch(console.error);
  }, []);

  const activar = async () => {
    setProcesando(true);
    setMensaje(null);
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== "granted") {
        setEstado(permiso === "denied" ? "bloqueado" : "inactivo");
        return;
      }

      const registro = await navigator.serviceWorker.ready;
      const sub = await registro.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
      });

      const res = await fetch("/api/push/suscripcion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) {
        await sub.unsubscribe();
        throw new Error((await res.json()).error || "No se pudo guardar la suscripción");
      }

      setSuscripcion(sub);
      setEstado("activo");
      setMensaje({ tipo: "ok", texto: "Notificaciones activadas en este dispositivo." });
    } catch (e: any) {
      setMensaje({ tipo: "error", texto: e.message || "No se pudieron activar las notificaciones" });
    } finally {
      setProcesando(false);
    }
  };

  const desactivar = async () => {
    if (!suscripcion) return;
    setProcesando(true);
    setMensaje(null);
    try {
      await fetch("/api/push/suscripcion", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: suscripcion.endpoint }),
      });
      await suscripcion.unsubscribe();
      setSuscripcion(null);
      setEstado("inactivo");
      setMensaje({ tipo: "ok", texto: "Notificaciones desactivadas en este dispositivo." });
    } catch (e: any) {
      setMensaje({ tipo: "error", texto: e.message || "No se pudieron desactivar" });
    } finally {
      setProcesando(false);
    }
  };

  const enviarPrueba = async () => {
    setProcesando(true);
    setMensaje(null);
    try {
      const res = await fetch("/api/push/prueba", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setMensaje({ tipo: "ok", texto: `Prueba enviada a ${data.enviadas} dispositivo(s).` });
    } catch (e: any) {
      setMensaje({ tipo: "error", texto: e.message || "No se pudo enviar la prueba" });
    } finally {
      setProcesando(false);
    }
  };

  const cambiarPreferencia = async (clave: TipoNotificacion, valor: boolean) => {
    if (!preferencias) return;
    const anteriores = preferencias;
    const nuevas = { ...preferencias, [clave]: valor };
    setPreferencias(nuevas);
    try {
      const res = await fetch("/api/push/preferencias", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nuevas),
      });
      if (!res.ok) throw new Error();
    } catch {
      setPreferencias(anteriores);
      setMensaje({ tipo: "error", texto: "No se pudo guardar la preferencia" });
    }
  };

  const textoEstado: Record<EstadoDispositivo, string> = {
    cargando: "Revisando...",
    "no-soportado": "Este navegador no soporta notificaciones push.",
    "ios-sin-instalar": "En iPhone/iPad primero debes instalar la app en tu pantalla de inicio.",
    bloqueado: "Bloqueaste las notificaciones para este sitio. Habilítalas desde la configuración del navegador y recarga la página.",
    activo: "Este dispositivo recibe notificaciones.",
    inactivo: "Este dispositivo no recibe notificaciones.",
  };

  return (
    <div className="animate-fade-in" style={{ paddingBottom: "3rem", maxWidth: "720px" }}>
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold">Notificaciones</h1>
      </div>

      <div className="glass-panel" style={{ padding: "1.5rem", marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1rem" }}>
          <Smartphone size={20} style={{ color: "var(--accent-primary)" }} />
          <h2 className="text-xl font-bold">Este dispositivo</h2>
        </div>

        <p style={{ color: estado === "activo" ? "var(--success)" : estado === "bloqueado" ? "var(--warning)" : "var(--text-secondary)", marginBottom: "1rem" }}>
          {textoEstado[estado]}
        </p>

        {estado === "ios-sin-instalar" && (
          <p style={{ color: "var(--text-secondary)", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
            Toca <Share size={16} /> <strong>Compartir</strong> en Safari y luego <strong>&quot;Agregar a pantalla de inicio&quot;</strong>. Abre la app desde ahí y regresa a esta pantalla.
          </p>
        )}

        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
          {estado === "inactivo" && (
            <button onClick={activar} className="btn btn-primary" disabled={procesando} style={{ gap: "0.5rem" }}>
              <Bell size={18} /> {procesando ? "Activando..." : "Activar notificaciones"}
            </button>
          )}
          {estado === "activo" && (
            <>
              <button onClick={enviarPrueba} className="btn btn-primary" disabled={procesando} style={{ gap: "0.5rem" }}>
                <Send size={18} /> Enviar prueba
              </button>
              <button onClick={desactivar} className="btn btn-secondary" disabled={procesando} style={{ gap: "0.5rem" }}>
                <BellOff size={18} /> Desactivar
              </button>
            </>
          )}
        </div>

        {mensaje && (
          <p style={{ marginTop: "1rem", color: mensaje.tipo === "ok" ? "var(--success)" : "var(--danger)" }}>{mensaje.texto}</p>
        )}
      </div>

      <div className="glass-panel" style={{ padding: "1.5rem" }}>
        <h2 className="text-xl font-bold" style={{ marginBottom: "0.25rem" }}>¿Qué quieres recibir?</h2>
        <p style={{ color: "var(--text-secondary)", marginBottom: "1.25rem", fontSize: "0.9rem" }}>
          Aplica a todos tus dispositivos con notificaciones activadas.
        </p>

        {!preferencias ? (
          <p style={{ color: "var(--text-muted)" }}>Cargando...</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            {TIPOS_NOTIFICACION.map((t) => (
              <label
                key={t.clave}
                htmlFor={`pref-${t.clave}`}
                style={{ display: "flex", alignItems: "center", gap: "0.75rem", padding: "0.85rem 1rem", borderRadius: "var(--border-radius-sm)", background: "rgba(255,255,255,0.03)", border: "1px solid var(--border-color)", cursor: "pointer" }}
              >
                <input
                  type="checkbox"
                  id={`pref-${t.clave}`}
                  checked={preferencias[t.clave]}
                  onChange={(e) => cambiarPreferencia(t.clave, e.target.checked)}
                  style={{ width: "1.25rem", height: "1.25rem", accentColor: "var(--accent-primary)", cursor: "pointer", flexShrink: 0 }}
                />
                <span style={{ display: "flex", flexDirection: "column" }}>
                  <span className="font-medium">{t.titulo}</span>
                  <span style={{ color: "var(--text-secondary)", fontSize: "0.85rem" }}>{t.descripcion}</span>
                </span>
              </label>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
