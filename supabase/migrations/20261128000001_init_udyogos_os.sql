-- UDYOG-OS Persistent Manufacturing OS Schema (PostgreSQL 17 / Supabase)
-- Applied to project: tmdpmoqxhhqgaojnoddc (ap-south-1 Mumbai)

CREATE TABLE IF NOT EXISTS public.workspaces (
  id text PRIMARY KEY,
  name text NOT NULL,
  sector text NOT NULL,
  district text NOT NULL,
  zone_id text NOT NULL,
  acres double precision NOT NULL CHECK (acres > 0),
  capex_cr double precision NOT NULL CHECK (capex_cr > 0),
  workers integer NOT NULL CHECK (workers > 0),
  raw_material_origin text NOT NULL DEFAULT 'Mumbai',
  customer_region text NOT NULL DEFAULT 'Delhi NCR',
  plant_type text NOT NULL DEFAULT 'Manufacturing Unit',
  nic_code text NOT NULL DEFAULT '29301',
  cpcb_category text NOT NULL DEFAULT 'Orange',
  status text NOT NULL DEFAULT 'Active Planning',
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.compliance_tasks (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  month_index integer NOT NULL CHECK (month_index >= 1 AND month_index <= 24),
  title text NOT NULL,
  authority text NOT NULL,
  category text NOT NULL,
  due_label text NOT NULL,
  frequency text NOT NULL,
  done boolean NOT NULL DEFAULT false,
  notes text NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.rfq_entries (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  vendor_name text NOT NULL,
  category text NOT NULL,
  source text NOT NULL DEFAULT 'mp_catalog',
  location text NOT NULL DEFAULT '',
  contact text NOT NULL DEFAULT '',
  source_url text NOT NULL DEFAULT '',
  cost_band text NOT NULL DEFAULT '',
  lead_time_weeks integer NOT NULL DEFAULT 8 CHECK (lead_time_weeks > 0),
  boq_summary text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Draft',
  quoted_price_inr double precision,
  quoted_gst_pct double precision,
  quoted_lead_weeks integer,
  warranty_months integer,
  quote_raw text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shop_floor_logs (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  line_name text NOT NULL DEFAULT 'General Line',
  severity text NOT NULL DEFAULT 'Medium',
  transcript text NOT NULL,
  action_item text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS workspaces_updated_idx
  ON public.workspaces (updated_at DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS compliance_tasks_workspace_idx
  ON public.compliance_tasks (workspace_id, month_index ASC);
CREATE INDEX IF NOT EXISTS rfq_entries_workspace_idx
  ON public.rfq_entries (workspace_id, created_at DESC);
CREATE INDEX IF NOT EXISTS shop_floor_logs_workspace_idx
  ON public.shop_floor_logs (workspace_id, created_at DESC);

ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compliance_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rfq_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_floor_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.workspaces, public.compliance_tasks, public.rfq_entries, public.shop_floor_logs FROM anon, authenticated;
GRANT ALL ON TABLE public.workspaces, public.compliance_tasks, public.rfq_entries, public.shop_floor_logs TO service_role;

CREATE POLICY "service_role_all_workspaces" ON public.workspaces
  FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_all_compliance_tasks" ON public.compliance_tasks
  FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_all_rfq_entries" ON public.rfq_entries
  FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_all_shop_floor_logs" ON public.shop_floor_logs
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.set_workspace_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER workspaces_set_updated_at
  BEFORE UPDATE ON public.workspaces
  FOR EACH ROW
  EXECUTE FUNCTION public.set_workspace_updated_at();
