export function PanelLead({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="mb-3">
      <h2 className="text-sm font-medium text-cyan-50">{title}</h2>
      {detail ? <p className="mt-1 text-xs leading-5 text-cyan-50/60">{detail}</p> : null}
    </div>
  );
}
