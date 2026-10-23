import Link from "next/link";

export default function PageHeader({
  title,
  backHref,
}: {
  title: string;
  backHref?: string;
}) {
  return (
    <header className="bg-card border-b border-divider sticky top-0 z-10">
      <div className="max-w-6xl mx-auto px-4 h-12 flex items-center">
        {backHref && (
          <Link href={backHref} className="text-text-secondary hover:text-primary mr-3 text-xl">
            ←
          </Link>
        )}
        <h1 className="text-base font-bold flex-1">{title}</h1>
      </div>
    </header>
  );
}
