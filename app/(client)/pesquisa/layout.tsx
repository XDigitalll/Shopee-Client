import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Pesquisar",
  description: "Pesquisa em todos os produtos da ShopeeMz: loja e Escolhas da ShopeeMz.",
};

export default function PesquisaLayout({ children }: { children: ReactNode }) {
  return children;
}
