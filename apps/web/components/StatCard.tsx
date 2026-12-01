export default function StatCard({ titulo, valor, clase }: { titulo: string; valor: number | string; clase?: string }) {
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-w-[130px]">
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">{titulo}</p>
      <p className={`mt-1 text-2xl font-bold ${clase ?? 'text-navy'}`}>{valor}</p>
    </div>
  );
}
