import {
  Bot, CalendarCheck, CircleCheck, Clock, Database, FileText, Mail, Mic, NotebookPen,
  ReceiptText, ScanSearch, ScrollText, Send, Sheet, Sparkles, Tags, WandSparkles, Bell, Webhook,
} from "lucide-react";
import type { ComponentType } from "react";
import { SlackIcon, WhatsAppIcon } from "../components/BrandIcons";
import type { IconKey } from "./flows";

type IconC = ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;

export const flowIcons: Record<IconKey, IconC> = {
  whatsapp: WhatsAppIcon as IconC,
  voice: Mic,
  agent: Bot,
  intent: ScanSearch,
  calendar: CalendarCheck,
  database: Database,
  check: CircleCheck,
  mail: Mail,
  sort: Tags,
  draft: NotebookPen,
  bell: Bell,
  clock: Clock,
  invoice: ReceiptText,
  send: Send,
  log: ScrollText,
  prompt: FileText,
  sheet: Sheet,
  slack: SlackIcon as IconC,
  wand: WandSparkles,
};

export { Sparkles, Webhook };
