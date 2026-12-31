import React from 'react';
import {
  BookOpen,
  Building2,
  Calculator,
  Car,
  Gift,
  Hammer,
  Package,
  Paintbrush,
  Pill,
  Shirt,
  ShoppingCart,
  Smartphone,
  Sofa,
  Sparkles,
  Sprout,
  Store,
  Tv,
  Users,
  Utensils,
} from 'lucide-react';
import { BusinessSectorIconId } from '../utils/loginAndSectors';

const SECTOR_ICON_MAP: Record<
  BusinessSectorIconId,
  React.ComponentType<{ className?: string }>
> = {
  building: Building2,
  paint: Paintbrush,
  hammer: Hammer,
  cart: ShoppingCart,
  pill: Pill,
  shirt: Shirt,
  smartphone: Smartphone,
  appliance: Tv,
  car: Car,
  book: BookOpen,
  sofa: Sofa,
  sparkles: Sparkles,
  store: Store,
  utensils: Utensils,
  sprout: Sprout,
  gift: Gift,
};

export const SectorIcon: React.FC<{
  icon: BusinessSectorIconId;
  className?: string;
}> = ({ icon, className = 'w-4 h-4' }) => {
  const Icon = SECTOR_ICON_MAP[icon] || Store;
  return <Icon className={className} />;
};

export const FeatureHighlightIcon: React.FC<{
  id: string;
  className?: string;
}> = ({ id, className = 'w-4 h-4' }) => {
  if (id === 'accounting') return <Calculator className={className} />;
  if (id === 'partners') return <Users className={className} />;
  return <Package className={className} />;
};
