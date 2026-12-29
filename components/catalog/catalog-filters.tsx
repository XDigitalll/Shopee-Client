import type { CatalogTaxonomy } from "@/lib/catalog";

export type CatalogFilterState = {
  search: string;
  category: string;
  subcategory: string;
  brand: string;
  promotion: boolean;
  bestSeller: boolean;
  newProduct: boolean;
};

export function CatalogFilters({
  filters,
  categories,
  brands,
  onChange,
  onSubmit,
}: {
  filters: CatalogFilterState;
  categories: CatalogTaxonomy[];
  brands: CatalogTaxonomy[];
  onChange: (filters: CatalogFilterState) => void;
  onSubmit: () => void;
}) {
  const mainCategories = categories.filter((category) => !category.parentId);
  const selectedMain = mainCategories.find((category) => category.slug === filters.category);
  const subcategories = categories.filter((category) => category.parentId === selectedMain?.id);
  return (
    <form className="grid grid-cols-2 gap-2 rounded-2xl border border-[#F2D4CC] bg-white p-3 shadow-sm sm:gap-3 sm:p-4 xl:grid-cols-[1.5fr_1fr_1fr_1fr_auto]" onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
      <input className="col-span-2 min-w-0 rounded-2xl border border-[#F2D4CC] px-4 py-2.5 xl:col-span-1 text-sm outline-none focus:border-[#E8431A]" value={filters.search} onChange={(event) => onChange({ ...filters, search: event.target.value })} placeholder="Pesquisar por nome, marca ou fornecedor" />
      <select className="min-w-0 rounded-2xl border border-[#F2D4CC] px-3 py-2.5 text-sm outline-none focus:border-[#E8431A]" value={filters.category} onChange={(event) => onChange({ ...filters, category: event.target.value, subcategory: "" })}>
        <option value="">Categorias</option>
        {mainCategories.map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}
      </select>
      <select className="min-w-0 rounded-2xl border border-[#F2D4CC] px-3 py-2.5 text-sm outline-none focus:border-[#E8431A] disabled:bg-slate-50 disabled:text-slate-400" value={filters.subcategory} disabled={!filters.category || subcategories.length === 0} onChange={(event) => onChange({ ...filters, subcategory: event.target.value })}>
        <option value="">{filters.category ? "Todas as subcategorias" : "Escolhe a categoria"}</option>
        {subcategories.map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}
      </select>
      <select className="min-w-0 rounded-2xl border border-[#F2D4CC] px-3 py-2.5 text-sm outline-none focus:border-[#E8431A]" value={filters.brand} onChange={(event) => onChange({ ...filters, brand: event.target.value })}>
        <option value="">Marcas</option>
        {brands.map((brand) => <option key={brand.id} value={brand.slug}>{brand.name}</option>)}
      </select>
      <button className="rounded-2xl bg-[#E8431A] px-5 py-2.5 text-sm font-black text-white" type="submit">Filtrar</button>
      <div className="col-span-2 flex flex-wrap gap-3 xl:col-span-5">
        {[
          ["promotion", "Promoção"],
          ["bestSeller", "Mais vendidos"],
          ["newProduct", "Novos"],
        ].map(([key, label]) => (
          <label key={key} className="inline-flex items-center gap-2 text-sm font-bold text-slate-700">
            <input type="checkbox" checked={Boolean(filters[key as keyof CatalogFilterState])} onChange={(event) => onChange({ ...filters, [key]: event.target.checked })} />
            {label}
          </label>
        ))}
      </div>
    </form>
  );
}
