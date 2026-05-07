export default function IncomePage() {
  return <ComingSoon title="Income" phase={2} />;
}

function ComingSoon({ title, phase }: { title: string; phase: number }) {
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">Coming in Phase {phase}.</p>
    </div>
  );
}
