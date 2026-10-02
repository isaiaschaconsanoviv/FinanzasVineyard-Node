export type TipoNotificacion = "entradas" | "gastos" | "promesas" | "aportaciones";

export const TIPOS_NOTIFICACION: { clave: TipoNotificacion; titulo: string; descripcion: string }[] = [
  { clave: "entradas", titulo: "Entradas confirmadas", descripcion: "Cuando se confirma que una entrada ya fue contada y está completa." },
  { clave: "gastos", titulo: "Nuevos gastos", descripcion: "Cada vez que se registra un gasto." },
  { clave: "promesas", titulo: "Nuevas promesas", descripcion: "Cuando alguien registra una promesa en un proyecto." },
  { clave: "aportaciones", titulo: "Aportaciones a promesas", descripcion: "Cuando se registra una aportación a una promesa." },
];
