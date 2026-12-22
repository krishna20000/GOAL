import {
  Sunrise,
  Utensils,
  Sun,
  Sparkles,
  Coffee,
  Footprints,
  Soup,
  Laptop,
  Moon,
  Clock,
  BookOpen,
  Dumbbell,
  Heart,
} from 'lucide-react';

export const SLOT_ICONS: Record<string, typeof Clock> = {
  sunrise: Sunrise,
  utensils: Utensils,
  sun: Sun,
  sparkles: Sparkles,
  coffee: Coffee,
  footprints: Footprints,
  soup: Soup,
  laptop: Laptop,
  moon: Moon,
  clock: Clock,
  book: BookOpen,
  dumbbell: Dumbbell,
  heart: Heart,
};

export const ICON_CHOICES = Object.keys(SLOT_ICONS);

export function SlotIcon({
  name,
  className = 'h-4 w-4',
}: {
  name: string;
  className?: string;
}) {
  const Icon = SLOT_ICONS[name] ?? Clock;
  return <Icon className={className} />;
}
