import { SUPPORT_EMAIL, SUPPORT_WHATSAPP_LABEL } from "@/lib/support-contacts";

/**
 * Identificação do operador, exigida pelo artigo 44.º da Lei n.º 3/2017 (firma, morada, registo, representante).
 * Os campos vazios não aparecem no site: preencher assim que houver o dado oficial, nunca com valores de exemplo.
 */
export const COMPANY = {
  brand: "ShopeeMz",
  operator: "X Digital",
  legalName: "",
  nuit: "",
  registrationNumber: "",
  licenceNumber: "",
  legalRepresentative: "",
  address: "Maputo, Moçambique",
  privacyContactName: "",
  email: SUPPORT_EMAIL,
  whatsapp: SUPPORT_WHATSAPP_LABEL,
  hours: "segunda a sexta-feira, das 08h às 18h",
};

export function companyIdentification(): string[] {
  const rows: [string, string][] = [
    ["Marca", `${COMPANY.brand}, operada pela ${COMPANY.legalName || COMPANY.operator}`],
    ["NUIT", COMPANY.nuit],
    ["N.º de registo comercial (NUEL)", COMPANY.registrationNumber],
    ["Alvará ou licença", COMPANY.licenceNumber],
    ["Representante legal", COMPANY.legalRepresentative],
    ["Morada", COMPANY.address],
    ["Email", COMPANY.email],
    ["Telefone e WhatsApp", COMPANY.whatsapp],
    ["Atendimento", COMPANY.hours],
  ];
  return rows.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}.`);
}

/** Data da versão em vigor dos textos legais (privacidade, termos, reembolsos e entrega). */
export const LEGAL_VERSION_DATE = "29 de Dezembro de 2026";
