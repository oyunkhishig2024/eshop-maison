// И-мэйлийн загварт өгөх өгөгдөл. Загвар DB, env-д хүрэхгүй: бүгдийг энд өгнө.
export type EmailItem = { name: string; options: string | null; qty: number; unitPriceMnt: number; imageUrl: string };

export type EmailOrder = {
  number: string;
  date: string;
  appUrl: string;
  orderUrl: string;
  items: EmailItem[];
  subtotalMnt: number;
  shippingMnt: number;
  totalMnt: number;
  taxMnt: number;
  shippingMethod: string;
  address: { name: string; phone: string; lines: string };
};
