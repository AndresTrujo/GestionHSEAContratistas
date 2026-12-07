import Link from "next/link";
import { AccessScanner } from "@/components/contratistas/EscanerAcceso";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import { require_employee_permission } from "@/lib/auth/guardas";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_translator } from "@/lib/idioma/idioma";

interface ScanAccessPageProps {
  searchParams: Promise<{ salida?: string }>;
}

export default async function ScanAccessPage({ searchParams }: ScanAccessPageProps) {
  await require_employee_permission("contratistas:registrar_ingresos");
  const { salida } = await searchParams;
  const t = await get_translator();

  // Salida iniciada desde "Dentro de planta": se espera el QR de ese colaborador.
  let expected: { entryId: string; name: string } | null = null;
  if (salida) {
    const { entries, providerEmployees } = get_repositories();
    const open = (await entries.list_open_entries()).find((entry) => entry.id === salida);
    if (open) {
      const employee = await providerEmployees.get_employee(open.providerEmployeeId);
      expected = {
        entryId: open.id,
        name: employee
          ? [employee.firstName, employee.middleName, employee.paternalSurname, employee.maternalSurname].filter(Boolean).join(" ")
          : t("contractors.common.workerFallback", { id: open.providerEmployeeId }),
      };
    }
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("modules.contratistas.title"), href: "/contratistas" },
          { label: t("contractors.common.plantEntries"), href: "/contratistas/ingresos" },
          { label: expected ? t("contractors.scan.registerExit") : t("contractors.common.scanQr") },
        ]}
      />
      <PageHeader
        title={expected ? t("contractors.scan.registerExit") : t("contractors.scan.titleScan")}
        subtitle={expected ? t("contractors.scan.exitSubtitle") : t("contractors.scan.scanSubtitle")}
      />
      {salida && !expected && (
        <p role="alert" className="mb-6 rounded-xl border border-yellow-500 bg-yellow-50 px-4 py-3 text-sm">
          {t("contractors.scan.notOpen")}
        </p>
      )}
      <AccessScanner expected={expected} />
      <p className="mt-6 text-center text-sm">
        <Link href="/contratistas/ingresos" className="font-bold text-brand-navy underline">
          {t("contractors.scan.back")}
        </Link>
      </p>
    </>
  );
}
