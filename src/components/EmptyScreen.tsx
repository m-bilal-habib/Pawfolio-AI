export function EmptyScreen({ title, hint }: { title: string; hint: string }) {
  return (
    <section className="p-4">
      <h1 className="text-xl font-semibold">{title}</h1>
      <div className="mt-4 rounded-xl border border-dashed bg-card p-6 text-sm text-muted-foreground">
        {hint}
      </div>
    </section>
  );
}
