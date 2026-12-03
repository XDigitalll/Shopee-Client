import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Política de Entrega",
  description: "Como funcionam entregas ShopeeMz em Maputo e províncias.",
};

export default function DeliveryPolicyPage() {
  return (
    <LegalPage
      eyebrow="Entrega"
      title="Política de Entrega"
      description="A entrega depende do tipo de pedido, disponibilidade local, chegada internacional e morada confirmada pelo cliente."
      updatedAt="23 de maio de 2026"
      sections={[
        {
          title: "Maputo",
          body: "Em Maputo, podemos entregar ao domicílio quando a morada está confirmada e o pedido está pronto para entrega. O cliente deve manter telefone e WhatsApp activos para coordenação.",
        },
        {
          title: "Províncias",
          body: "Para províncias, a entrega pode ser feita por parceiros logísticos, transporte indicado pelo cliente ou outro método combinado com a equipa. Custos e prazos são confirmados antes do envio.",
        },
        {
          title: "Prazos estimados",
          items: [
            "Pedidos locais dependem de disponibilidade e confirmação de pagamento.",
            "Pedidos internacionais dependem da loja fornecedora, transporte internacional, alfandega e recepção local.",
            "Prazos apresentados são estimativas e podem mudar por factores fora do controlo da ShopeeMz.",
          ],
        },
        {
          title: "Custos de entrega",
          body: "Custos de entrega podem variar conforme zona, urgencia, peso, volume, transportadora e tentativa adicional. O valor e informado na cotação, no pedido ou antes da entrega.",
        },
        {
          title: "Tentativas falhadas",
          items: [
            "Se o cliente não atender, não estiver disponível ou a morada estiver incorrecta, uma nova tentativa pode ter custo adicional.",
            "Se a falha for da operação ShopeeMz ou do estafeta, faremos nova coordenação sem custo adicional quando aplicavel.",
            "Pedidos não reclamados durante muito tempo podem ser arquivados conforme contacto previo com o cliente.",
          ],
        },
      ]}
      cta={{ label: "Ver reembolsos", href: "/refunds" }}
    />
  );
}
