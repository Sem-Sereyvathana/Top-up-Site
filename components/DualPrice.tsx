export default function DualPrice({
  usd,
  className = "",
}: {
  usd: number;
  className?: string;
  khrClassName?: string;
  stacked?: boolean;
}) {
  return <span className={className}>${usd.toFixed(2)}</span>;
}
