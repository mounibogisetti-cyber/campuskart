import {
  BookOpen,
  Calculator,
  Armchair,
  FlaskConical,
  Home,
  Laptop,
  Package,
  Refrigerator,
} from 'lucide-react';

export function getCategoryIcon(category: string) {
  const key = category.toLowerCase();
  if (key.includes('calc')) return Calculator;
  if (key.includes('lab') || key.includes('apron')) return FlaskConical;
  if (key.includes('elec')) return Laptop;
  if (key.includes('furn')) return Armchair;
  if (key.includes('fridge') || key.includes('micro')) return Refrigerator;
  if (key.includes('book') || key.includes('station')) return BookOpen;
  if (key.includes('hostel')) return Home;
  return Package;
}

export function MediaFallback({
  category,
  title,
  className = '',
}: {
  category: string;
  title?: string;
  className?: string;
}) {
  const Icon = getCategoryIcon(category);
  return (
    <div
      className={`w-full h-full flex flex-col items-center justify-center bg-[#ECFDF5] text-[#14532D] p-4 text-center ${className}`}
    >
      <Icon className="w-8 h-8 stroke-[1.6]" aria-hidden="true" />
      <span className="mt-2 text-xs font-medium text-[#166534] line-clamp-2 max-w-[160px]">
        {title || category}
      </span>
    </div>
  );
}
