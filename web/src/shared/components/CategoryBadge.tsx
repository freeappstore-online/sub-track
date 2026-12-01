import { Badge } from '@freeappstore/sdk/ui';
import {
  Dumbbell,
  Film,
  Laptop,
  Music,
  Newspaper,
  Package,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { CATEGORY_LABELS } from '@/shared/data/popular-services';
import type { SubscriptionCategory } from '@/shared/types/models';

const CATEGORY_ICONS: Record<SubscriptionCategory, typeof Film> = {
  streaming: Film,
  music: Music,
  software: Laptop,
  news: Newspaper,
  fitness: Dumbbell,
  utilities: Zap,
  insurance: ShieldCheck,
  other: Package,
};

export function CategoryIcon({
  category,
  className = 'w-4 h-4',
}: {
  category: SubscriptionCategory;
  className?: string;
}) {
  const Icon = CATEGORY_ICONS[category] ?? Package;
  return <Icon className={className} aria-hidden="true" />;
}

export function CategoryBadge({ category }: { category: SubscriptionCategory }) {
  return (
    <Badge variant="default">
      <CategoryIcon category={category} className="w-3 h-3" />
      <span>{CATEGORY_LABELS[category]}</span>
    </Badge>
  );
}
