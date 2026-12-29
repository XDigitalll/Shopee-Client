import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { COMPANY, LEGAL_VERSION_DATE } from "@/lib/company-info";

export const metadata: Metadata = {
  title: "Reembolsos e Cancelamentos",
  description: "Quando podes cancelar, desistir ou devolver um produto na ShopeeMz, e como recebes o reembolso.",
};

export default function RefundsPage() {
  return (
    <LegalPage
      eyebrow="Reembolsos"
      title="Política de Reembolso e Cancelamento"
      description="Quando podes cancelar, desistir da compra ou devolver um produto, quanto recebes de volta e em que prazo. Esta política completa os Termos de Uso."
      updatedAt={LEGAL_VERSION_DATE}
      sections={[
        {
          title: "1. Cancelar antes de receber",
          items: [
            "Antes de pagares: cancelas sem custo. Uma cotação não aceite não te obriga a nada.",
            "Depois de pagares e antes da compra ao fornecedor: devolvemos tudo o que pagaste.",
            "Depois da compra ao fornecedor: pedimos o cancelamento à loja. Se já não for possível, podes desistir quando receberes o produto (secção 2).",
          ],
        },
        {
          title: "2. Desistir depois de receber",
          body: "Tens 7 dias úteis, a contar da recepção, para desistir da compra sem dar motivo. Devolves o produto completo e sem uso além do necessário para o experimentar. Só pagas o custo directo de o devolver à nossa sede.",
          highlight:
            "Ficam de fora os produtos personalizados ou feitos por medida, os que pela sua natureza não podem ser devolvidos ou se estragam depressa, e os serviços já iniciados com o teu consentimento. Se houver defeito, aplica-se sempre a secção 3.",
        },
        {
          title: "3. Produto com defeito, errado ou diferente",
          items: [
            "Avisa-nos até 30 dias depois de descobrires o problema, dentro do prazo de garantia.",
            "Podes pedir reparação, substituição, redução do preço ou devolução do dinheiro.",
            "O transporte de devolução é por nossa conta.",
          ],
        },
        {
          title: "4. Outros casos em que devolvemos o dinheiro",
          items: [
            "Produto indisponível depois do pagamento.",
            "Pagamento em duplicado ou cobrado por engano.",
            "Produto retirado por mudança de preço do fornecedor, ou descida de preço antes da compra.",
            "Encomenda não entregue dentro do prazo, nos termos da secção 12 dos Termos de Uso.",
            "Diferença a teu favor na pesagem.",
            "Pedido cancelado pela ShopeeMz sem culpa tua.",
          ],
        },
        {
          title: "5. Como e quando recebes",
          items: [
            "Pedimos-te que confirmes o número ou a conta onde queres receber.",
            "Os reembolsos aprovados são normalmente pagos em 5 a 10 dias úteis.",
            "Nos casos de desistência, falta de entrega ou produto indisponível, o prazo máximo é de 30 dias, como prevê a Lei n.º 3/2017.",
            "As taxas da transferência do reembolso são por nossa conta. Podes acompanhar o estado no extrato da encomenda.",
          ],
        },
        {
          title: "6. Como pedir",
          body: `Escreve para ${COMPANY.email} ou para o WhatsApp ${COMPANY.whatsapp}, com o código do pedido, o que aconteceu e, se houver defeito, fotografias. Se recusarmos o pedido, explicamos porquê e podes reclamar nos termos da secção 22 dos Termos de Uso.`,
        },
      ]}
      cta={{ label: "Ver política de entrega", href: "/delivery-policy" }}
    />
  );
}
