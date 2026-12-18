export type Restaurant = { id: string; name: string; slug: string };

export type Category = {
  id: string;
  restaurant_id: string;
  name: string;
  emoji: string;
  position: number;
};

export type Product = {
  id: string;
  restaurant_id: string;
  category_id: string;
  name: string;
  description: string;
  price: number;
  image_url: string;
  is_veg: boolean;
  is_available: boolean;
  position: number;
};

export type OrderItem = { id: string; name: string; price: number; qty: number };

// Waiter ke paas aaya hua order (abhi database me nahi hai)
export type PendingOrder = {
  id: string;
  table: string;
  items: OrderItem[];
  total: number;
  at: number;
};

// Accept hone ke baad database me stored order
export type Order = {
  id: string;
  restaurant_id: string;
  table_number: string;
  items: OrderItem[];
  total: number;
  status: string;
  created_at: string;
};

export function guessEmoji(name: string): string {
  const n = name.toLowerCase();
  const map: [string[], string][] = [
    [["starter", "snack", "appetizer"], "🥗"],
    [["sabji", "sabzi", "curry", "main", "gravy"], "🍛"],
    [["roti", "naan", "bread", "paratha"], "🫓"],
    [["rice", "biryani", "pulao"], "🍚"],
    [["dessert", "sweet", "ice cream"], "🍨"],
    [["drink", "beverage", "juice", "lassi", "shake", "tea", "coffee"], "🥤"],
    [["soup"], "🍲"],
    [["pizza"], "🍕"],
    [["burger"], "🍔"],
    [["noodle", "chinese"], "🍜"],
  ];
  for (const [keys, emoji] of map) {
    if (keys.some((k) => n.includes(k))) return emoji;
  }
  return "🍽️";
}