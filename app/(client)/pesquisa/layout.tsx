import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Pesquisar",
  description: "Pesquisa em todos os produtos da ShopeeMz: pronta entrega e por encomenda.",
};

export default function PesquisaLayout({ children }: { children: ReactNode }) {
  return children;
}
