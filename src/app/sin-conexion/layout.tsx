import type { ReactNode } from "react";
import { OfflineShell } from "@/components/sin_conexion/OfflineShell";

/** Pantallas del trabajo sin conexión: no consultan la sesión en el servidor (se guardan en la caché del dispositivo). */
export default function OfflineLayout({ children }: { children: ReactNode }) {
  return <OfflineShell>{children}</OfflineShell>;
}
