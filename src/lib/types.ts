export type Organization = {
  id: string;
  name: string;
  slug: string;
  logo_url?: string | null;
  plan_id?: string | null;
};

export type EventStatus = "draft" | "published" | "live" | "completed" | "cancelled";

export type NexusEvent = {
  id: string;
  organization_id: string;
  name: string;
  description?: string | null;
  venue?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  capacity?: number | null;
  status: EventStatus;
};

export type Attendee = {
  id: string;
  organization_id: string;
  full_name: string;
  email?: string | null;
  phone?: string | null;
};

export type PassStatus = "active" | "redeemed" | "revoked" | "expired";

export type Pass = {
  id: string;
  event_id: string;
  attendee_id: string;
  public_id: string;
  status: PassStatus;
  category?: string | null;
  expires_at?: string | null;
};

export type ScanResult = "accepted" | "rejected" | "duplicate" | "expired" | "revoked";
