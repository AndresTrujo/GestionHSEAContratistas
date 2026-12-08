import { readFile } from "node:fs/promises";
import path from "node:path";
import type { WorkPermit } from "@/domain/permisos";
import { build_jsa_pdf_with_template, type JsaPdfContext } from "./jsa_pdf";

/** Plantilla controlada FO-0066; se lee del disco (no se expone en `public`). */
const templatePath = path.join(process.cwd(), "plantillas", "FO-0066_JSA.pdf");

export function read_jsa_template(): Promise<Uint8Array> {
  return readFile(templatePath);
}

/** Llena la plantilla FO-0066 con los datos del JSA y devuelve el PDF. */
export async function build_jsa_pdf(permit: WorkPermit, context: JsaPdfContext): Promise<Uint8Array> {
  return build_jsa_pdf_with_template(await read_jsa_template(), permit, context);
}
