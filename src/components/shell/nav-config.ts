import {
  BarChart3Icon,
  BellIcon,
  BriefcaseIcon,
  Building2Icon,
  CalendarClockIcon,
  FileSignatureIcon,
  FileTextIcon,
  HandshakeIcon,
  HeartIcon,
  HomeIcon,
  KanbanSquareIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  LockKeyholeIcon,
  ReceiptIcon,
  ScaleIcon,
  SearchIcon,
  UsersIcon,
  WebhookIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";

export type Area = "account" | "agent" | "broker" | "manage";
export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}
export interface NavSection {
  title?: string;
  items: NavItem[];
}

export const AREA_META: Record<Area, { label: string; home: string }> = {
  account: { label: "Client portal", home: "/account" },
  agent: { label: "Agent workspace", home: "/agent" },
  broker: { label: "Brokerage console", home: "/broker" },
  manage: { label: "Property management", home: "/manage" },
};

export const NAV: Record<Area, NavSection[]> = {
  account: [
    {
      items: [
        { href: "/account", label: "Dashboard", icon: LayoutDashboardIcon, exact: true },
        { href: "/account/favorites", label: "Favorites", icon: HeartIcon },
        { href: "/account/searches", label: "Saved searches", icon: SearchIcon },
        { href: "/account/showings", label: "Showings", icon: CalendarClockIcon },
      ],
    },
    {
      title: "Buying",
      items: [
        { href: "/account/offers", label: "Offers", icon: HandshakeIcon },
        { href: "/account/deals", label: "Deals & escrow", icon: FileSignatureIcon },
      ],
    },
    {
      title: "Renting",
      items: [
        { href: "/account/rent", label: "Lease & rent", icon: KeyRoundIcon },
        { href: "/account/maintenance", label: "Maintenance", icon: WrenchIcon },
      ],
    },
    { items: [{ href: "/account/notifications", label: "Notifications", icon: BellIcon }] },
  ],
  agent: [
    {
      items: [
        { href: "/agent", label: "Dashboard", icon: LayoutDashboardIcon, exact: true },
        { href: "/agent/listings", label: "Listings", icon: HomeIcon },
        { href: "/agent/showings", label: "Showings", icon: CalendarClockIcon },
        { href: "/agent/pipeline", label: "Pipeline", icon: KanbanSquareIcon },
      ],
    },
    {
      title: "Transactions",
      items: [
        { href: "/agent/offers", label: "Offers", icon: HandshakeIcon },
        { href: "/agent/deals", label: "Deals", icon: FileSignatureIcon },
        { href: "/agent/private-access", label: "Private access", icon: LockKeyholeIcon },
      ],
    },
  ],
  broker: [
    {
      items: [
        { href: "/broker", label: "Overview", icon: BarChart3Icon, exact: true },
        { href: "/broker/agents", label: "Agents", icon: UsersIcon },
        { href: "/broker/commissions", label: "Commissions", icon: ReceiptIcon },
        { href: "/broker/ledger", label: "Ledger", icon: ScaleIcon },
        { href: "/broker/integrations", label: "Integrations", icon: WebhookIcon },
      ],
    },
    {
      title: "Workspace",
      items: [
        { href: "/agent", label: "Agent workspace", icon: BriefcaseIcon, exact: true },
        { href: "/agent/pipeline", label: "Org pipeline", icon: KanbanSquareIcon },
      ],
    },
  ],
  manage: [
    {
      items: [
        { href: "/manage", label: "Overview", icon: BarChart3Icon, exact: true },
        { href: "/manage/properties", label: "Properties", icon: Building2Icon },
        { href: "/manage/leases", label: "Leases", icon: KeyRoundIcon },
        { href: "/manage/invoices", label: "Rent invoices", icon: ReceiptIcon },
        { href: "/manage/maintenance", label: "Maintenance", icon: WrenchIcon },
        { href: "/manage/statements", label: "Owner statements", icon: FileTextIcon },
        { href: "/manage/ledger", label: "Ledger", icon: ScaleIcon },
      ],
    },
  ],
};
