import {
  CircleHelp, Fuel, Gift, GraduationCap, Home, Pill, Plane, Plug, ShoppingCart, Tag, Utensils, Wifi,
  type LucideIcon,
} from 'lucide-react';

const icons: Record<string, LucideIcon> = {
  cart: ShoppingCart,
  circleHelp: CircleHelp,
  fuel: Fuel,
  gift: Gift,
  graduationCap: GraduationCap,
  home: Home,
  pill: Pill,
  plane: Plane,
  plug: Plug,
  tag: Tag,
  utensils: Utensils,
  wifi: Wifi,
};

export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  const Icon = icons[name] ?? Tag;
  return <Icon className={className} aria-hidden />;
}
