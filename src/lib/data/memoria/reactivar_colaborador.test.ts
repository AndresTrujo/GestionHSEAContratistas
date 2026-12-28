import { beforeAll, describe, expect, it } from "vitest";
import { firstAdminEmployeeNumber } from "@/config/permisos";
import type { ActorIdentity } from "@/domain/acceso";
import type { DataRepositories } from "../repositorios";
import { create_memory_repositories } from "./repositorios_memoria";

const hsea: ActorIdentity = { kind: "EMPLEADO", employeeNumber: firstAdminEmployeeNumber };

let repositories: DataRepositories;
let employeeId = 0;
let ownAdmin: ActorIdentity;
let ownWorker: ActorIdentity;
let otherAdmin: ActorIdentity;

async function create_provider(name: string, taxId: string): Promise<number> {
  const provider = await repositories.providers.register_provider({
    name,
    taxId,
    imssEmployerRegistration: null,
    contactEmail: "contacto@prueba.mx",
    phone: null,
    contractorTypes: ["MANTENIMIENTO"],
    contactFirstName: "Ana",
    contactPaternalSurname: "Prueba",
    contactMaternalSurname: null,
  });
  await repositories.providers.set_provider_status(provider.id, "ACTIVO", null, firstAdminEmployeeNumber);
  return provider.id;
}

async function create_actor(providerId: number, firstName: string, isAdministrator: boolean): Promise<ActorIdentity> {
  const { user } = await repositories.providerUsers.create_user(
    { providerId, firstName, paternalSurname: "Prueba", maternalSurname: null, providerEmployeeId: null, email: null, isAdministrator },
    hsea,
  );
  return { kind: "USUARIO_PROVEEDOR", providerUserId: user.id };
}

beforeAll(async () => {
  repositories = create_memory_repositories();
  const providerId = await create_provider("Proveedor propio", "ABC010101AB1");
  const otherProviderId = await create_provider("Otro proveedor", "XYZ010101AB1");
  ownAdmin = await create_actor(providerId, "Admin", true);
  ownWorker = await create_actor(providerId, "Colaborador", false);
  otherAdmin = await create_actor(otherProviderId, "Ajeno", true);
  const employee = await repositories.providerEmployees.add_employee(
    providerId,
    {
      firstName: "Juan",
      middleName: null,
      paternalSurname: "Pérez",
      maternalSurname: null,
      curp: "PEPJ010101HDFRRN09",
      nss: "12345678901",
      jobTitle: "Soldador",
    },
    hsea,
  );
  employeeId = employee.id;
  await repositories.providerEmployees.deactivate_employee(employeeId, "terminó su contrato", ownAdmin);
});

describe("reactivar a un colaborador dado de baja", () => {
  it("no puede un colaborador sin ser administrador ni el administrador de otro proveedor", async () => {
    for (const actor of [ownWorker, otherAdmin]) {
      await expect(repositories.providerEmployees.reactivate_employee(employeeId, "regresa", actor)).rejects.toThrow(/Acceso denegado/);
    }
  });

  it("el administrador de su proveedor lo reactiva, con motivo obligatorio", async () => {
    await expect(repositories.providerEmployees.reactivate_employee(employeeId, " ", ownAdmin)).rejects.toThrow(/motivo/i);
    const employee = await repositories.providerEmployees.reactivate_employee(employeeId, "regresa", ownAdmin);
    expect(employee).toMatchObject({ active: true, terminationDate: null });
  });

  it("HSEA también puede reactivarlo", async () => {
    await repositories.providerEmployees.deactivate_employee(employeeId, "baja", ownAdmin);
    expect((await repositories.providerEmployees.reactivate_employee(employeeId, "error", hsea)).active).toBe(true);
  });
});
