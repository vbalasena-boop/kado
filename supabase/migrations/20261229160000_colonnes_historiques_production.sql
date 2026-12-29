-- Colonnes créées à la main en production au lancement, absentes des migrations :
-- une base neuve (test, reprise après incident) ne pouvait pas charger l'espace commerçant.
-- Sans effet en production, où elles existent déjà avec les mêmes types et défauts.
alter table businesses
  add column if not exists stripe_customer_id text,
  add column if not exists stripe_subscription_id text;

alter table wheel_configs
  add column if not exists collect_email boolean not null default false;
