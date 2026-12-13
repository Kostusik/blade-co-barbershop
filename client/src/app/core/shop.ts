/** Facts about the (fictional) shop. The time zone must match SHOP_TIMEZONE on the server. */
export const SHOP = {
  name: 'Blade & Co.',
  phone: '+380 32 000 00 00',
  phoneHref: 'tel:+380320000000',
  address: '14 Virmenska St, Lviv',
  timeZone: 'Europe/Kyiv',
  horizonDays: 30,
  cancelWindowHours: 2,
} as const;

export const DEMO_ACCOUNTS = [
  { role: 'Client', email: 'client@demo.com', password: 'Client123!' },
  { role: 'Admin', email: 'admin@demo.com', password: 'Admin123!' },
] as const;
