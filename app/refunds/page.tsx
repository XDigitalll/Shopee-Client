import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Reembolsos e Cancelamentos",
  description: "Regras simples de cancelamento e reembolso para pedidos ShopeeMz.",
};

export default function RefundsPage() {
  return (
    <LegalPage
      eyebrow="Reembolsos"
      title="Política de Reembolso e Cancelamento"
      description="Queremos que saibas em que momentos podes cancelar, quando o reembolso e possível e o que acontece quando o produto já foi comprado ao fornecedor."
      updatedAt="23 de maio de 2026"
      sections={[
        {
          title: "Antes da cotação",
          body: "Podes cancelar um pedido antes de receber ou aceitar a cotação. Se ainda não houve pagamento, não existe valor a reembolsar.",
        },
        {
          title: "Depois da cotação e antes do pagamento",
          body: "Se não concordares com a cotação, podes simplesmente não avançar. O pedido pode ser arquivado sem custo.",
        },
        {
          title: "Depois do pagamento",
          items: [
            "Se ainda não compramos o produto ao fornecedor, podemos cancelar e reembolsar o valor pago, descontando custos bancarios ou operacionais quando existirem.",
            "Se o produto já foi comprado, o cancelamento depende das regras da loja fornecedora e do estado do envio.",
            "Se houver diferenca de cambio, taxa ou custo logistico já confirmado, o reembolso pode ser parcial.",
          ],
        },
        {
          title: "Produto já comprado ao fornecedor",
          body: "Quando a compra internacional já foi feita, a ShopeeMz fica sujeita as políticas do fornecedor, transportadora e plataforma de origem. Se o fornecedor aceitar devolução ou cancelamento, ajudamos a conduzir o processo.",
        },
        {
          title: "Casos elegiveis para reembolso",
          items: [
            "Produto indisponível depois do pagamento e antes da compra.",
            "Pagamento confirmado em duplicado.",
            "Pedido cancelado pela ShopeeMz por impossibilidade operacional antes da compra.",
            "Falha de entrega causada por erro comprovado da nossa operação, quando não for possível nova entrega.",
          ],
        },
        {
          title: "Falha na entrega",
          body: "Se a entrega falhar por endereço errado, telefone indisponível ou ausência do cliente, podem existir custos adicionais para nova tentativa. Se a falha for nossa, avaliamos nova entrega ou reembolso conforme o caso.",
        },
      ]}
      cta={{ label: "Ver política de entrega", href: "/delivery-policy" }}
    />
  );
}
