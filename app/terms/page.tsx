import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { COMPANY, LEGAL_VERSION_DATE, companyIdentification } from "@/lib/company-info";

const description =
  "Condições para comprar na ShopeeMz: produtos de pronta entrega, por encomenda e por link, preços, peso, pagamentos, entrega, desistência, garantia e reclamações.";

export const metadata: Metadata = {
  title: "Termos de Uso",
  description,
  openGraph: { title: "Termos de Uso", description },
};

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Termos"
      title="Termos de Uso"
      description="Estes termos são o contrato entre ti e a ShopeeMz quando usas o site ou fazes um pedido. Lê-os antes de encomendar. Podes guardá-los ou imprimi-los a partir do navegador."
      updatedAt={LEGAL_VERSION_DATE}
      sections={[
        {
          title: "1. Quem somos",
          items: companyIdentification(),
        },
        {
          title: "2. O que é regulado por estes termos",
          body: "Estes termos aplicam-se a três formas de compra:",
          items: [
            "Pronta entrega: produtos que já estão em Moçambique e são vendidos pela ShopeeMz.",
            "Por encomenda: produtos do nosso catálogo que mandamos vir do estrangeiro depois da tua compra.",
            "Compra por link: compramos por ti, numa loja estrangeira, o produto que nos indicas, depois de aceitares uma cotação.",
          ],
          bodyLines: [
            "Fazem parte do contrato a cotação ou a página do produto que aceitaste, a Política de Reembolso e Cancelamento e a Política de Entrega. Se houver contradição, vale o que for mais favorável ao consumidor.",
            "As marcas SHEIN, TEMU, Amazon, AliExpress e outras pertencem aos seus titulares. A ShopeeMz é um serviço independente e, salvo indicação expressa, não representa essas lojas.",
          ],
        },
        {
          title: "3. Quem pode comprar e a tua conta",
          items: [
            "Deves ter 18 anos ou mais. Um menor só pode comprar através dos pais ou do representante legal.",
            "Os dados que nos dás devem ser verdadeiros e estar actualizados, sobretudo o telefone e a morada.",
            "Se pedires sem conta, podemos criar uma ligada ao teu telefone, com senha temporária, para acompanhares o pedido.",
            "Guarda a tua palavra-passe e os códigos de verificação. Se suspeitares de uso indevido, avisa-nos logo.",
            "Podes encerrar a conta quando quiseres, contactando o apoio. Os pedidos em curso são concluídos ou cancelados conforme estes termos.",
          ],
        },
        {
          title: "4. Como se forma o contrato",
          items: [
            "Pronta entrega e por encomenda: escolhes o produto, revês o carrinho, corriges o que for preciso e confirmas a compra. O contrato forma-se quando confirmamos o pedido.",
            "Compra por link: enviar um pedido é grátis e não te obriga a comprar. Analisamos o produto e enviamos uma cotação. O contrato forma-se quando a aceitas.",
            "Recebes um código de pedido e podes consultar o pedido, os preços e os pagamentos na tua conta.",
            "Se detectares um erro num pedido enviado, avisa-nos o mais depressa possível, de preferência em 24 horas.",
          ],
          bodyLines: [
            "Podemos recusar um pedido por motivo justificado, como produto proibido, indisponível, dados falsos ou suspeita fundada de fraude. Dizemos-te o motivo, salvo se a lei o impedir, e devolvemos o que tiveres pago.",
          ],
        },
        {
          title: "5. Preços e cotações",
          items: [
            "Os preços são apresentados em meticais. A cotação discrimina o produto, o transporte, os impostos e taxas aplicáveis e o prazo previsto.",
            "A cotação é válida até à data nela indicada. Se não tiver data, vale 10 dias a contar da recepção.",
            "Se um preço publicado tiver um erro evidente, avisamos-te antes de avançar e podes aceitar o preço correcto ou cancelar sem custo.",
            "Não cobramos nada que não tenha sido informado e aceite por ti.",
          ],
        },
        {
          title: "6. Se o preço do fornecedor mudar depois de pagares",
          items: [
            "Subida até 3% no preço do produto: a ShopeeMz paga a diferença.",
            "Subida acima de 3%: escolhes entre pagar a diferença desse produto ou retirá-lo. Tens 72 horas para decidir.",
            "Se aceitares pagar a diferença, tens 48 horas para o fazer.",
            "Descida de preço antes da compra: devolvemos-te a diferença.",
            "Depois de comprarmos ao fornecedor, o preço do produto fica fechado.",
          ],
          highlight:
            "Se não responderes ou não pagares a diferença dentro destes prazos, esse produto é retirado da encomenda e o valor pago por ele é devolvido. Enviamos avisos antes.",
        },
        {
          title: "7. Peso da encomenda",
          items: [
            "Nalguns produtos o custo do peso já está incluído no preço. Noutros, é calculado quando a encomenda chega a Moçambique. A página do produto ou a cotação diz qual é o teu caso.",
            "Quando o peso é pago à chegada, pesamos os pacotes e mostramos-te o peso, o preço por quilo e o total antes de pagares.",
            "Podes pedir a revisão da pesagem se achares que há erro. Uma diferença a teu favor é devolvida.",
          ],
          highlight: "Quando o peso é pago à chegada, a encomenda só é entregue ou levantada depois de esse valor estar pago.",
        },
        {
          title: "8. Pagamentos",
          items: [
            "Aceitamos os meios mostrados no momento do pagamento, como M-Pesa, e-Mola e transferência bancária.",
            "Paga apenas para os números e contas indicados no site. Confirma sempre o nome do destinatário.",
            "Quando o pagamento é manual, envias o comprovativo e a nossa equipa valida-o antes de avançar com o pedido.",
            "Se o valor saiu da tua conta e o pagamento não aparece, não pagues outra vez: contacta-nos com o comprovativo.",
            "Um valor cobrado por engano ou em duplicado é devolvido por inteiro.",
          ],
        },
        {
          title: "9. O que te cabe a ti",
          items: [
            "Confirmar o link, a cor, o tamanho, o modelo e a quantidade antes de aceitares a cotação.",
            "Indicar uma morada completa e um telefone onde possas ser contactado.",
            "Dar as informações ou documentos que a alfândega pedir, dentro do prazo indicado.",
            "Usar o site de boa-fé: sem comprovativos falsos, dados de outra pessoa sem autorização, ataques ao sistema ou compras para fins ilícitos.",
          ],
        },
        {
          title: "10. Produtos que não compramos",
          items: [
            "Armas, munições, explosivos, drogas, produtos falsificados, pornografia ilegal e qualquer produto cuja compra, transporte ou importação seja proibida.",
            "Medicamentos, suplementos, alimentos, plantas, animais, baterias, equipamentos de telecomunicações e outros produtos regulados podem exigir autorização ou ser recusados pelo transportador ou pelas autoridades.",
          ],
        },
        {
          title: "11. Importação e alfândega",
          bodyLines: [
            "Tratamos da importação dos produtos por encomenda e das compras por link, segundo a legislação aduaneira e fiscal em vigor. As autoridades podem inspeccionar, reter ou reclassificar a mercadoria.",
            "Se uma retenção resultar de informação falsa que deste ou de um documento que te pedimos e não entregaste, podemos descontar no reembolso os custos comprovados que isso causou. Se a retenção não for da tua responsabilidade, a encomenda não cumprida é reembolsada.",
          ],
        },
        {
          title: "12. Prazos e entrega",
          items: [
            "O prazo é o indicado na página do produto ou na cotação. Se nada for indicado, é de 30 dias a contar da encomenda.",
            "Se o prazo passar sem entrega, podes pôr fim ao contrato por escrito, com um aviso de 7 dias. Devolvemos o que pagaste até 30 dias depois desse aviso.",
            "Se o produto ficar indisponível, informamos-te e devolvemos o valor pago no máximo em 30 dias a contar do dia em que o soubermos.",
            "Podes receber na morada confirmada ou, quando disponível, levantar na nossa sede com o código de levantamento.",
            "O risco de perda ou dano é nosso até a encomenda te ser entregue, a ti ou a quem indicares.",
          ],
          bodyLines: [
            "Na entrega, verifica a embalagem e o conteúdo. Se houver dano visível, regista-o com o estafeta e tira fotografias. Não o fazeres não te tira direitos, mas ajuda a resolver mais depressa.",
          ],
        },
        {
          title: "13. Direito de desistir da compra",
          bodyLines: [
            "Nas compras à distância, podes desistir sem dar motivo até 7 dias úteis depois de receberes o produto. Este prazo respeita o artigo 21.º da Lei n.º 22/2009 e o artigo 46.º da Lei n.º 3/2017. Se não te tivermos dado as informações que a lei exige, o prazo é de 14 dias úteis (artigo 45.º da Lei n.º 3/2017).",
            `Para desistir, escreve para ${COMPANY.email} ou para o WhatsApp ${COMPANY.whatsapp}, com o código do pedido. Combinamos contigo a devolução à nossa sede. O produto deve vir completo e sem uso além do necessário para o experimentar.`,
            "Devolvemos os valores pagos o mais depressa possível e nunca depois de 30 dias a contar da desistência. Só suportas o custo directo de nos devolver o produto.",
          ],
          highlight:
            "Este direito não se aplica a produtos feitos por medida ou personalizados para ti, a produtos que pela sua natureza não podem ser devolvidos ou se estragam depressa, nem a serviços já iniciados com o teu consentimento antes do fim do prazo. Estas excepções não afectam os teus direitos quando o produto tem defeito.",
        },
        {
          title: "14. Cancelamento e reembolso",
          items: [
            "Antes de pagares: cancelas sem custo.",
            "Depois de pagares e antes de comprarmos ao fornecedor: devolvemos tudo o que pagaste.",
            "Depois da compra ao fornecedor: pedimos o cancelamento à loja. Se já não for possível, manténs o direito de desistir quando receberes o produto, nos termos da secção 13.",
            "Se formos nós a cancelar sem culpa tua, devolvemos tudo o que pagaste.",
          ],
          bodyLines: ["Os prazos e a forma de pagamento dos reembolsos estão na Política de Reembolso e Cancelamento."],
        },
        {
          title: "15. Garantia e produtos com defeito",
          items: [
            "Os bens duradouros têm garantia de bom estado e bom funcionamento de pelo menos 1 ano, salvo mau uso.",
            "Se o produto tiver defeito, vier errado ou não corresponder ao descrito, avisa-nos até 30 dias depois de o descobrires. Fotografias, vídeo e a embalagem ajudam-nos a avaliar.",
            "Podes pedir a reparação, a substituição, a redução do preço ou o fim do contrato com devolução do dinheiro.",
            "Se o defeito não for corrigido em 30 dias, a escolha entre substituição, devolução do dinheiro e redução do preço é tua.",
            "O tempo em que estiveres sem o produto por causa da reparação não conta para a garantia.",
            "Não pagas o transporte de devolução de um produto com defeito ou enviado por engano nosso.",
          ],
        },
        {
          title: "16. A nossa responsabilidade",
          bodyLines: [
            "Respondemos pelo serviço que prestamos e pelos produtos que vendemos ou importamos, nos termos da lei. Ajudamos-te também a fazer valer a garantia do fabricante, quando exista.",
            "Não respondemos por danos causados só por mau uso do produto, por informação errada que nos deste, por terceiros sem ligação connosco ou por casos de força maior.",
          ],
          highlight:
            "Nada nestes termos exclui ou limita direitos que a lei te dá como consumidor, incluindo o direito a indemnização por defeitos, por dolo ou por negligência.",
        },
        {
          title: "17. Força maior",
          body: "Nem tu nem nós respondemos por atrasos causados por factos imprevisíveis e inevitáveis, como catástrofes, guerra, epidemias, encerramento de fronteiras ou falhas gerais de energia ou comunicações. Avisamos-te logo que possível e indicamos um novo prazo. Se não quiseres esperar, podes cancelar e receber o valor correspondente ao que não foi cumprido.",
        },
        {
          title: "18. Suspensão da conta",
          body: "Podemos suspender uma conta por fraude, uso ilícito, risco de segurança ou violação grave destes termos. A medida é proporcional ao caso e comunicada com o motivo, com antecedência sempre que isso não agrave o risco. Podes contestar junto do apoio. A suspensão não te retira os pedidos já pagos nem os reembolsos a que tens direito.",
        },
        {
          title: "19. Conteúdos e propriedade intelectual",
          items: [
            "A marca, os textos, as imagens e o software do site pertencem à ShopeeMz ou a quem nos autorizou a usá-los. Não os podes copiar para fins comerciais sem autorização escrita.",
            "As fotografias, avaliações e textos que envias continuam a ser teus. Autorizas-nos a usá-los apenas para tratar o teu pedido e, no caso das avaliações, para as publicar no site.",
            "As avaliações devem ser verdadeiras e respeitosas. Podemos retirar conteúdos ilícitos, ofensivos ou falsos.",
          ],
        },
        {
          title: "20. Dados pessoais e comunicações",
          body: "Tratamos os teus dados segundo a Política de Privacidade. As mensagens electrónicas trocadas entre nós, incluindo por WhatsApp e email, servem de registo do que foi combinado.",
        },
        {
          title: "21. Alterações a estes termos",
          body: "Cada pedido segue os termos em vigor no dia em que o fizeste. Se mudarmos os termos de forma importante, avisamos os clientes com conta pelo menos 15 dias antes. As alterações não se aplicam a pedidos já feitos, salvo se te beneficiarem ou se a lei o impuser.",
        },
        {
          title: "22. Reclamações, lei aplicável e tribunais",
          items: [
            `Fala primeiro connosco: ${COMPANY.email} ou WhatsApp ${COMPANY.whatsapp}. Respondemos até 30 dias.`,
            "Tens direito a usar o livro de reclamações, previsto no Decreto n.º 27/2016.",
            "Podes recorrer às associações de defesa do consumidor, à Inspecção Nacional das Actividades Económicas (INAE), ao Ministério Público ou ao tribunal competente. Falar connosco primeiro não é obrigatório.",
          ],
          bodyLines: [
            "Aplica-se a lei moçambicana, em especial a Lei n.º 22/2009 (Defesa do Consumidor), o Decreto n.º 27/2016, a Lei n.º 3/2017 (Transacções Electrónicas) e o Código Civil. São competentes os tribunais que a lei determinar. Se viveres noutro país, manténs a protecção obrigatória que a lei desse país te garanta.",
          ],
        },
        {
          title: "23. Disposições finais",
          body: "Se uma parte destes termos for inválida, o resto continua a valer. Em caso de dúvida, vale a interpretação mais favorável ao consumidor. Se não exercermos um direito numa ocasião, isso não significa que renunciamos a ele.",
        },
      ]}
      cta={{ label: "Ver política de privacidade", href: "/privacy" }}
    />
  );
}
