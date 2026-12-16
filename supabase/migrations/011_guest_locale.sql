-- Idioma del formulario de solicitud, para correos posteriores al huésped.
alter table public.reservations
  add column if not exists guest_locale text not null default 'es';

alter table public.reservations
  drop constraint if exists reservations_guest_locale_check;

alter table public.reservations
  add constraint reservations_guest_locale_check
  check (guest_locale in ('es', 'en'));
