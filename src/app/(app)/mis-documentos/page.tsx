import { redirect } from "next/navigation";
import { get_session } from "@/lib/auth/sesion";
import { get_translator } from "@/lib/idioma/idioma";

/** Un colaborador de proveedor entra directo a su propia ficha de documentos (solo lectura). */
export default async function MyDocumentsPage() {
  const session = await get_session();
  if (!session || session.kind !== "USUARIO_PROVEEDOR" || session.isAdministrator) redirect("/inicio");
  if (session.providerEmployeeId === null) {
    const t = await get_translator();
    return <p className="text-neutral-dark">{t("myDocuments.notLinked")}</p>;
  }
  redirect(`/contratistas/${session.providerId}/personal/${session.providerEmployeeId}/documentos`);
}
