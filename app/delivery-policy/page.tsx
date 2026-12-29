import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { LEGAL_VERSION_DATE } from "@/lib/company-info";

export const metadata: Metadata = {
  title: "Política de Entrega",
  description: "Como funcionam as entregas e os levantamentos da ShopeeMz em Maputo e nas províncias.",
};

export default function DeliveryPolicyPage() {
  return (
    <LegalPage
      eyebrow="Entrega"
      title="Política de Entrega"
      description="Como recebes a tua encomenda, em que prazo e com que custos. Esta política completa os Termos de Uso."
      updatedAt={LEGAL_VERSION_DATE}
      sections={[
        {
          title: "1. Onde e como entregamos",
          items: [
            "Maputo: entrega na morada confirmada ou, quando disponível, levantamento na nossa sede.",
            "Províncias: por parceiros de transporte ou outro método combinado contigo antes do envio.",
            "Para levantar, traz o código de levantamento. Não o partilhes com quem não vai buscar a encomenda por ti.",
          ],
        },
        {
          title: "2. Prazos",
          items: [
            "O prazo é o indicado na página do produto ou na cotação. Se nada for indicado, é de 30 dias.",
            "Nas encomendas internacionais, o prazo inclui a loja, o transporte e a alfândega.",
            "Se houver atraso, avisamos-te e indicamos um novo prazo. Podes aceitá-lo ou pôr fim ao contrato, nos termos da secção 12 dos Termos de Uso.",
          ],
        },
        {
          title: "3. Custos",
          body: "O custo da entrega depende da zona, do peso e do volume, e é-te mostrado antes de o aceitares.",
          highlight: "Se a tua encomenda tiver o peso pago à chegada, só é entregue ou levantada depois de esse valor estar pago.",
        },
        {
          title: "4. Se a entrega não for possível",
          items: [
            "Se não estiveres ou a morada estiver errada, contactamos-te e a encomenda volta à nossa sede.",
            "Uma nova tentativa por motivo que te seja imputável pode ter custo. Informamos o valor antes e só avançamos se o aceitares.",
            "Se a falha for nossa ou do estafeta, a nova entrega é grátis.",
            "Não damos destino a uma encomenda por levantar sem antes te contactarmos e te darmos um prazo razoável.",
          ],
        },
        {
          title: "5. Ao receber",
          body: "Confirma a embalagem e o conteúdo. Se houver dano ou falta, regista-o com o estafeta, tira fotografias e avisa-nos. O risco de perda ou dano é nosso até a encomenda te ser entregue.",
        },
      ]}
      cta={{ label: "Ver reembolsos", href: "/refunds" }}
    />
  );
}
