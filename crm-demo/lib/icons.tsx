import {
  Briefcase, Construction, Factory, GraduationCap, Mail, MapPin, MessageCircle, Phone, ShoppingBag, SquareCheck, Stethoscope,
  StickyNote, Truck, Users, Warehouse,
} from "lucide-react";
import type { ActivityType, IndustryId } from "@/domain/types";

export const ACTIVITY_ICON: Record<ActivityType, typeof Phone> = {
  call: Phone,
  meeting: Users,
  visit: MapPin,
  email: Mail,
  whatsapp: MessageCircle,
  note: StickyNote,
  task: SquareCheck,
};

export const ACTIVITY_LABEL: Record<ActivityType, string> = {
  call: "Call",
  meeting: "Meeting",
  visit: "Visit",
  email: "Email",
  whatsapp: "WhatsApp",
  note: "Note",
  task: "Task",
};

export const INDUSTRY_ICON: Record<IndustryId, typeof Factory> = {
  manufacturing: Factory,
  trading: Warehouse,
  services: Briefcase,
  retail: ShoppingBag,
  healthcare: Stethoscope,
  education: GraduationCap,
  construction: Construction,
  logistics: Truck,
};
