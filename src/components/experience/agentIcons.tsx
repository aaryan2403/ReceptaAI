import {
  Bot, Briefcase, Building2, Car, Dumbbell, GraduationCap, Headphones, Heart, Hotel, House, Landmark, Monitor, PawPrint,
  Scale, Scissors, Shield, ShoppingBag, Smile, Stethoscope, Thermometer, Truck, Users, Utensils, Wrench, Zap, type LucideIcon,
} from 'lucide-react'

// Icon slugs an agent config may use. Keep in sync with EXPERIENCE_ICONS in netlify/lib/experienceConfig.ts.
const AGENT_ICONS: Record<string, LucideIcon> = {
  wrench: Wrench, zap: Zap, thermometer: Thermometer, smile: Smile, stethoscope: Stethoscope, car: Car, home: House,
  hotel: Hotel, 'shopping-bag': ShoppingBag, landmark: Landmark, shield: Shield, monitor: Monitor, users: Users,
  headphones: Headphones, building: Building2, truck: Truck, 'graduation-cap': GraduationCap, utensils: Utensils, bot: Bot,
  briefcase: Briefcase, heart: Heart, scissors: Scissors, 'paw-print': PawPrint, dumbbell: Dumbbell, scale: Scale,
}

export function AgentIcon({ icon, size = 22 }: { icon: string; size?: number }) {
  const Icon = AGENT_ICONS[icon] ?? Bot
  return <Icon size={size} aria-hidden="true" />
}
