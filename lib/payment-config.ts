/**
 * Interruptor do pagamento online PaySuite na loja.
 *
 * Desligado por omissão (2026-12): a PaySuite está com problemas e todos os pagamentos passam a ser por
 * transferência (M-Pesa, e-Mola ou banco) com envio de comprovativo, validado pela equipa financeira.
 *
 * Para voltar a ligar, definir NEXT_PUBLIC_PAYSUITE_ENABLED=true no ambiente do client e fazer novo build
 * (variáveis NEXT_PUBLIC_* ficam fixas no build). O código da PaySuite foi mantido, apenas escondido.
 *
 * Isto só controla o que o cliente vê. Para bloquear também no servidor, o backend tem
 * `app.paysuite.enabled` (variável APP_PAYSUITE_ENABLED=false).
 */
export const PAYSUITE_ENABLED = process.env.NEXT_PUBLIC_PAYSUITE_ENABLED === "true";
