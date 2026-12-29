import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { COMPANY, LEGAL_VERSION_DATE, companyIdentification } from "@/lib/company-info";

const description =
  "Que dados pessoais a ShopeeMz recolhe, para que os usa, com quem os partilha, durante quanto tempo os guarda e como podes exercer os teus direitos.";

export const metadata: Metadata = {
  title: "Política de Privacidade",
  description,
  openGraph: { title: "Política de Privacidade", description },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Privacidade"
      title="Política de Privacidade"
      description="Esta política explica, de forma clara, que dados pessoais tratamos, porquê, com quem os partilhamos, durante quanto tempo os guardamos e que direitos tens. Aplica-se ao site, à conta de cliente, aos pedidos e aos contactos connosco por WhatsApp, Telegram, email ou telefone."
      updatedAt={LEGAL_VERSION_DATE}
      sections={[
        {
          title: "1. Quem é responsável pelos teus dados",
          body: "A entidade abaixo decide para que fins e de que forma os teus dados são tratados. É a responsável pelo tratamento, a que a Lei n.º 3/2017 chama processador de dados.",
          items: [
            ...companyIdentification(),
            `Contacto para privacidade${COMPANY.privacyContactName ? ` (${COMPANY.privacyContactName})` : ""}: ${COMPANY.email}, com o assunto "Privacidade".`,
          ],
        },
        {
          title: "2. Leis e princípios que seguimos",
          items: [
            "Constituição da República de Moçambique, artigo 71.º: protecção dos dados pessoais em registos informáticos.",
            "Lei n.º 3/2017, de 9 de Janeiro (Transacções Electrónicas), em especial os artigos 40.º (publicidade electrónica), 44.º (informação ao consumidor) e 63.º a 65.º (dados pessoais).",
            "Convenção da União Africana sobre Cibersegurança e Protecção de Dados Pessoais (Convenção de Malabo), ratificada por Moçambique pela Resolução n.º 5/2019, de 20 de Junho.",
            "Leis n.º 13/2026 (segurança cibernética) e n.º 14/2026 (crimes cibernéticos), de 1 de Julho.",
            "Lei n.º 22/2009, de 28 de Setembro (Defesa do Consumidor), e o seu regulamento, aprovado pelo Decreto n.º 27/2016, de 18 de Julho.",
          ],
          bodyLines: [
            "Usamos ainda como referência de boas práticas o Regulamento Geral sobre a Protecção de Dados da União Europeia, o RGPD (Regulamento (UE) 2016/679). Quando o RGPD, ou outra lei estrangeira, se aplicar ao teu caso, tens também os direitos que essa lei te dá.",
            "Em Dezembro de 2026, a Assembleia da República aprovou na especialidade uma proposta de Lei de Protecção de Dados Pessoais. À data desta versão não temos conhecimento da sua publicação no Boletim da República. Quando entrar em vigor, actualizaremos esta política.",
          ],
        },
        {
          title: "3. Que dados recolhemos",
          items: [
            "Identificação e contacto: nome, telefone, email, número de WhatsApp e fotografia de perfil. A data de nascimento e o género são facultativos.",
            "Conta: palavra-passe (guardada apenas em forma cifrada irreversível), forma de registo, contactos verificados, preferências de notificação e dados de sessão.",
            "Pedidos: links, descrições, fotografias e capturas de ecrã que envias, variantes, quantidades, cotações, carrinho, histórico e avaliações de produtos.",
            "Entrega: cidade, bairro, rua, número da casa, ponto de referência, ligação do Google Maps que indiques e escolha entre entrega e levantamento.",
            "Peso da encomenda: número de pacotes, peso, valor cobrado e fotografias dos pacotes e da balança.",
            "Pagamentos: valor, método, referência da transacção, comprovativo enviado e número para onde queres receber um reembolso. Não pedimos nem guardamos o PIN do M-Pesa ou do e-Mola, nem os dados do teu cartão.",
            "Comunicações: mensagens trocadas connosco, notificações enviadas e pedidos de apoio.",
            "Dados técnicos: endereço IP, tipo de navegador, data e hora dos acessos e registos de segurança e de erros.",
          ],
          highlight:
            "Não envies dados sensíveis (saúde, religião, opinião política, vida íntima ou dados biométricos) em pedidos, fotografias ou mensagens. Não precisamos deles.",
        },
        {
          title: "4. De onde vêm os dados",
          items: [
            "De ti, quando crias conta, fazes um pedido, pagas ou falas connosco.",
            "Da Google, se escolheres \"Entrar com Google\": nome, email e fotografia de perfil.",
            "Dos operadores de pagamento, bancos, lojas fornecedoras, transportadoras e estafetas, sobre o estado do teu pagamento ou da tua encomenda.",
            "Do teu dispositivo, de forma automática, para manter a sessão e proteger o serviço.",
            "De outra pessoa que faça um pedido para te ser entregue. Quem indica dados de terceiros deve informá-los e ter legitimidade para o fazer.",
          ],
        },
        {
          title: "5. Para que usamos os dados e com que fundamento",
          items: [
            "Criar e gerir a conta, preparar cotações, comprar, importar, pesar, cobrar, entregar e reembolsar: necessário para o contrato contigo ou para os passos que pediste antes dele.",
            "Enviar avisos sobre o teu pedido, pagamento, entrega ou segurança da conta: necessário para o contrato.",
            "Emitir documentos, manter a contabilidade, tratar do desalfandegamento e responder às autoridades: obrigação legal.",
            "Prevenir fraude, proteger contas e sistemas, resolver reclamações e defender direitos: interesse legítimo, sem se sobrepor aos teus direitos fundamentais.",
            "Melhorar o site com estatísticas que não te identificam: interesse legítimo.",
            "Enviar promoções e novidades, e tratar os dados facultativos do perfil: o teu consentimento, que podes retirar quando quiseres.",
          ],
          bodyLines: [
            "Sem os dados indispensáveis (nome, contacto, pedido, pagamento e morada, quando há entrega) não conseguimos cumprir o pedido. Se quisermos usar os teus dados para um fim novo e incompatível com estes, avisamos antes e, quando necessário, pedimos o teu consentimento.",
          ],
        },
        {
          title: "6. Conta criada a partir de um pedido",
          body: "Se fizeres um pedido sem conta, podemos criar uma conta ligada ao teu telefone e dar-te uma senha temporária, para acompanhares o pedido. Ao entrar pela primeira vez, defines a tua própria senha. Podes pedir o encerramento dessa conta em qualquer momento, nos termos da secção 12.",
        },
        {
          title: "7. Publicidade",
          body: "As promoções estão desligadas por omissão. Só as enviamos se as activares ou nos casos em que o artigo 40.º da Lei n.º 3/2017 o permite. Cada mensagem identifica quem a envia e permite recusar as seguintes, sem custo. Recusar publicidade não afecta os avisos sobre os teus pedidos.",
        },
        {
          title: "8. Com quem partilhamos os dados",
          body: "Não vendemos nem alugamos os teus dados. Partilhamos apenas o necessário com:",
          items: [
            "Lojas e fornecedores: os dados do produto e, só quando a compra ou o transporte o exigir, o nome e os dados de entrega.",
            "Transportadoras, despachantes e estafetas: nome, contacto, morada e dados da encomenda.",
            "Bancos, operadores de carteira móvel e prestadores de pagamento, como a PaySuite, quando esse meio estiver disponível.",
            "Alojamento do site e do sistema: Vercel e Render. Base de dados e ficheiros: Supabase.",
            "Mensagens: serviços de email, WhatsApp (Meta), Telegram e as ferramentas de automatização que os ligam ao nosso sistema.",
            "Google: início de sessão, se o escolheres, tipos de letra do site e mapas, quando os abres.",
            "Consultores jurídicos, contabilistas e auditores, sujeitos a sigilo.",
            "Tribunais, Ministério Público, autoridades fiscais, aduaneiras e outras, quando a lei ou uma decisão o exigir.",
            "Uma entidade que venha a adquirir ou suceder no negócio, com aviso prévio aos clientes e respeito por esta política.",
          ],
          bodyLines: [
            "Quem trata dados por nossa conta só os pode usar para prestar o serviço contratado. Continuamos responsáveis pelos dados que lhes entregamos, como prevê o artigo 65.º da Lei n.º 3/2017. O WhatsApp, o Telegram e a Google tratam também dados segundo as suas próprias políticas.",
          ],
        },
        {
          title: "9. Transferência de dados para fora de Moçambique",
          body: "Alguns destes prestadores e muitas das lojas fornecedoras estão noutros países, pelo que os teus dados podem ser tratados fora de Moçambique, em países cujas regras podem ser diferentes. Só transferimos o necessário para cumprir o teu pedido, prestar o serviço ou cumprir a lei. Avaliamos as garantias de protecção oferecidas pelos prestadores e aplicaremos as condições que a legislação moçambicana venha a exigir. Podes pedir-nos informação sobre os países e as garantias aplicáveis ao teu caso.",
        },
        {
          title: "10. Durante quanto tempo guardamos os dados",
          items: [
            "Conta e perfil: enquanto a conta existir. Depois do encerramento, eliminamos ou tornamos anónimo o que já não for necessário.",
            "Pedidos, pagamentos, pesagens e reembolsos: durante a relação contigo e, depois, pelos prazos da lei comercial, fiscal e aduaneira e enquanto puder haver reclamação ou acção judicial.",
            "Comunicações e pedidos de apoio: enquanto forem necessários para tratar o assunto e provar o que foi combinado.",
            "Registos técnicos e de segurança: pelo tempo necessário para detectar e investigar incidentes.",
            "Consentimento para publicidade: até o retirares. Guardamos o registo da recusa para a respeitar.",
          ],
          bodyLines: [
            "Quando a lei obriga a conservar um dado que pediste para apagar, limitamos o seu uso a essa obrigação.",
          ],
        },
        {
          title: "11. Como protegemos os dados",
          bodyLines: [
            "Usamos ligações cifradas (HTTPS), palavras-passe guardadas em forma cifrada irreversível, códigos de verificação com validade curta, limites a tentativas repetidas e acesso interno conforme a função de cada pessoa. Nenhum sistema é totalmente seguro, mas revemos estas medidas para reduzir os riscos.",
            "Se houver uma violação de segurança com risco para ti, avisamos-te sem demora injustificada e, sempre que possível, até 72 horas depois de a conhecermos. Explicamos o que aconteceu, que dados estão em causa e o que podes fazer. Comunicamos também às autoridades competentes quando a lei o exigir.",
          ],
          highlight:
            "Nunca te pedimos a palavra-passe, o PIN da carteira móvel ou um código de verificação por chamada ou mensagem. Se alguém o fizer em nosso nome, não respondas e avisa-nos.",
        },
        {
          title: "12. Os teus direitos",
          items: [
            "Informação e acesso: saber se temos dados teus, quais são, e receber uma cópia.",
            "Correcção: corrigir, completar ou actualizar os teus dados. Muitos podem ser alterados no perfil.",
            "Eliminação: pedir que apaguemos os dados que já não são necessários ou que tratámos sem fundamento.",
            "Oposição: opor-te a um tratamento e, sempre, à publicidade.",
            "Limitação: pedir que suspendamos o uso dos dados enquanto analisamos uma reclamação.",
            "Portabilidade: receber os dados que nos deste num formato de uso corrente.",
            "Retirar o consentimento, sem afectar o que foi feito antes.",
            "Pedir que uma pessoa reveja uma decisão automática que te afecte de forma relevante.",
          ],
          bodyLines: [
            `Envia o pedido para ${COMPANY.email} ou pelo WhatsApp ${COMPANY.whatsapp}, a partir do contacto ligado à tua conta. Podemos pedir uma confirmação de identidade, só com os dados necessários. Respondemos até 30 dias. Se o pedido for complexo, avisamos dentro desse prazo e explicamos a demora. Não cobramos pelo exercício normal destes direitos.`,
            "Se recusarmos um pedido, no todo ou em parte, explicamos o motivo e como podes reclamar.",
          ],
        },
        {
          title: "13. Decisões automáticas",
          body: "Não criamos perfis para decidir quem pode comprar nem decidimos cotações, reembolsos ou suspensões de conta só por meios automáticos. Há, porém, prazos que o sistema aplica sozinho. Por exemplo, um produto sai da encomenda se não responderes a uma mudança de preço ou não pagares a diferença dentro do prazo indicado. És avisado antes e podes pedir que a equipa reveja o caso.",
        },
        {
          title: "14. Cookies e armazenamento no dispositivo",
          body: "Usamos apenas o que é necessário para o site funcionar. Não usamos cookies de publicidade nem ferramentas de análise de terceiros.",
          items: [
            "shopee_client_session: mantém a sessão iniciada. Dura 1 dia.",
            "shopee_client_refresh: renova a sessão sem novo início de sessão. Dura 30 dias.",
            "shopee_client_profile: mostra o teu nome, email e fotografia no site. Dura 1 dia.",
            "Armazenamento temporário do navegador: guarda os produtos seleccionados no carrinho, o produto a adicionar depois do início de sessão, os dados de acesso temporários de uma conta nova e a página a que deves voltar. Apaga-se ao fechar o separador.",
          ],
          bodyLines: [
            "Podes apagar ou bloquear cookies no navegador, mas sem os cookies de sessão não consegues entrar na conta. Se viermos a usar cookies que não sejam necessários, pediremos primeiro o teu consentimento.",
          ],
        },
        {
          title: "15. Menores",
          body: "O serviço destina-se a maiores de 18 anos. Não recolhemos conscientemente dados de menores sem autorização dos pais ou do representante legal. Se és pai, mãe ou representante e achas que um menor nos deu dados, contacta-nos para os eliminarmos.",
        },
        {
          title: "16. Ligações para outros sites",
          body: "O site tem ligações para lojas e serviços de terceiros. Quando os visitas, aplicam-se as políticas de privacidade deles, que não controlamos.",
        },
        {
          title: "17. Reclamações",
          bodyLines: [
            `Começa por nos contactar: ${COMPANY.email}. Queremos resolver o problema directamente contigo.`,
            "Podes também reclamar junto do INTIC, a entidade reguladora das tecnologias de informação e comunicação, da autoridade de protecção de dados que a lei vier a designar, do Ministério Público ou dos tribunais. Se viveres noutro país, podes ainda recorrer à autoridade de protecção de dados desse país, quando for competente.",
          ],
        },
        {
          title: "18. Alterações a esta política",
          body: "Publicamos aqui cada nova versão, com a respectiva data. Se a mudança for importante, avisamos os clientes com conta pelo menos 15 dias antes de se lhes aplicar, salvo se a lei exigir aplicação imediata ou se a mudança só te beneficiar. Quando a mudança depender do teu consentimento, pedimo-lo: continuar a usar o site não o substitui.",
        },
      ]}
      cta={{ label: "Ver termos de uso", href: "/terms" }}
    />
  );
}
