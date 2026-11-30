"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Select } from "@/components/ui/Select";

export default function EditGastoForm({ gasto }: { gasto: any }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [formData, setFormData] = useState({
    fecha: new Date(gasto.fecha).toISOString().split('T')[0],
    cuenta: gasto.cuenta || "",
    concepto: gasto.concepto || "",
    importe: gasto.importe?.toString() || "",
    pagado: gasto.pagado ?? true,
    metodo: gasto.metodo === 'BANCO' ? 'BANCO' : 'EFECTIVO'
  });
  const [customAccounts, setCustomAccounts] = useState<any[]>([]);

  useEffect(() => {
    fetch('/api/cuentas')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          setCustomAccounts(data.filter((c: any) => c.activa));
        }
      })
      .catch(console.error);
  }, []);

  const handleChange = (e: any) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setFormData({ ...formData, [e.target.name]: value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch(`/api/gastos/${gasto.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Error al actualizar");
      }

      router.push("/gastos");
      router.refresh();
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <div className="animate-fade-in" style={{ maxWidth: '600px', margin: '0 auto' }}>
      <div className="page-header">
        <h1 className="text-3xl font-bold">Editar Gasto</h1>
        <Link href="/gastos" className="btn btn-secondary">
          Cancelar
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="glass-panel p-8">
        {error && (
          <div className="mb-6 p-4" style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', border: '1px solid var(--danger)', borderRadius: '8px', color: 'var(--danger)' }}>
            {error}
          </div>
        )}

        <div className="input-group">
          <label>Fecha</label>
          <input 
            type="date" 
            name="fecha" 
            value={formData.fecha} 
            onChange={handleChange} 
            className="input-field"
            required 
          />
        </div>

        <div className="input-group mt-4">
          <label>Cuenta</label>
          <Select
            id="cuenta"
            name="cuenta"
            value={formData.cuenta}
            onChange={handleChange}
            options={[
              { value: "10% Diezmo", label: "Diezmo (10%)" },
              { value: "3% Viña Nacional", label: "Viña Nacional (3%)" },
              { value: "Misiones (10%)", label: "Misiones (10%)" },
              { value: "Eventos (5%)", label: "Eventos (5%)" },
              { value: "Aguinaldo Pastor", label: "Aguinaldo Pastor" },
              { value: "Ingreso", label: "Fondo General (Ingreso)" },
              ...customAccounts.map(c => ({ value: c.nombre, label: c.nombre }))
            ]}
            required
          />
        </div>

        <div className="input-group mt-4">
          <label>Concepto / Descripción</label>
          <input 
            type="text" 
            name="concepto" 
            value={formData.concepto} 
            onChange={handleChange} 
            className="input-field"
            placeholder="Ej. Pago de luz eléctrica de Agosto"
            required 
          />
        </div>

        <div className="input-group mt-4 mb-8">
          <label>Importe</label>
          <div style={{ position: 'relative' }}>
            <span style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }}>$</span>
            <input 
              type="number" 
              step="0.01"
              name="importe" 
              value={formData.importe} 
              onChange={handleChange} 
              className="input-field w-full"
              style={{ paddingLeft: '2rem' }}
              placeholder="0.00"
              required 
            />
          </div>
        </div>

        <div className="input-group mb-6">
          <label>Pagado con</label>
          <Select
            id="metodo"
            name="metodo"
            value={formData.metodo}
            onChange={handleChange}
            options={[
              { value: "EFECTIVO", label: "Efectivo" },
              { value: "BANCO", label: "Banco (transferencia / tarjeta)" }
            ]}
            required
          />
        </div>

        <div className="mb-6" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '1rem', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
          <input
            type="checkbox"
            id="pagado"
            name="pagado"
            checked={formData.pagado}
            onChange={handleChange}
            style={{ width: '1.25rem', height: '1.25rem', accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
          />
          <label htmlFor="pagado" style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column' }}>
            <span className="font-medium" style={{ color: formData.pagado ? 'var(--success)' : 'var(--warning)' }}>
              {formData.pagado ? 'Gasto Pagado' : 'Pendiente por Pagar'}
            </span>
            <span className="text-xs text-gray-400">
              {formData.pagado ? 'El dinero ya fue entregado/transferido.' : 'Aún se debe este importe.'}
            </span>
          </label>
        </div>

        <button type="submit" className="btn btn-primary w-full" disabled={loading} style={{ padding: '0.8rem' }}>
          {loading ? "Actualizando..." : "Guardar Cambios"}
        </button>
      </form>
    </div>
  );
}
