export type Item = {
  id: string;
  name: string;
  short: string;
  size: string;
  price: number;
  stock: number;
  emoji: string;
  barcode?: string;
  shopName?: string;
};

// Presentation fallback. The page replaces this list with live Supabase rows
// when the Nukkad demo dataset has been loaded successfully.
const DEMO_SHOPS = [
  "Sharma Kirana Store",
  "Gupta General Store",
  "Lajpat Fresh Mart",
  "Verma Daily Needs",
  "Saini Provision Store",
] as const;

export const INITIAL_INVENTORY: Item[] = [
  { id: "atta", name: "Aashirvaad Whole Wheat Atta", short: "Aashirvaad Atta", size: "5 kg", price: 325, stock: 18, emoji: "🌾", barcode: "8909000000001" },
  { id: "milk", name: "Amul Taaza Milk", short: "Amul Taaza Milk", size: "1 L", price: 30, stock: 25, emoji: "🥛", barcode: "8909000000002" },
  { id: "parle-g", name: "Parle-G Biscuits", short: "Parle-G Biscuits", size: "800 g", price: 75, stock: 15, emoji: "🍪", barcode: "8909000000003" },
  { id: "salt", name: "Tata Iodised Salt", short: "Tata Salt", size: "1 kg", price: 28, stock: 10, emoji: "🧂", barcode: "8909000000004" },
  { id: "oil", name: "Fortune Sunflower Oil", short: "Fortune Sunflower Oil", size: "1 L", price: 160, stock: 12, emoji: "🫗", barcode: "8909000000005" },
  { id: "tea", name: "Tata Tea Premium", short: "Tata Tea Premium", size: "500 g", price: 285, stock: 9, emoji: "🫖", barcode: "8909000000006" },
  { id: "maggi", name: "Maggi 2-Minute Noodles", short: "Maggi Noodles", size: "Pack of 12", price: 168, stock: 20, emoji: "🍜", barcode: "8909000000007" },
  { id: "surf", name: "Surf Excel Easy Wash", short: "Surf Excel", size: "1 kg", price: 135, stock: 7, emoji: "🧺", barcode: "8909000000008" },
  { id: "dettol", name: "Dettol Original Soap", short: "Dettol Soap", size: "125 g", price: 42, stock: 16, emoji: "🧼", barcode: "8909000000009" },
  { id: "good-day", name: "Britannia Good Day Cashew Cookies", short: "Good Day Cookies", size: "200 g", price: 40, stock: 14, emoji: "🍪", barcode: "8909000000010" },
  { id: "bread", name: "Britannia White Bread", short: "Britannia Bread", size: "400 g", price: 50, stock: 8, emoji: "🍞", barcode: "8909000000011" },
  { id: "dairy-milk", name: "Cadbury Dairy Milk", short: "Dairy Milk", size: "50 g", price: 40, stock: 22, emoji: "🍫", barcode: "8909000000012" },
  { id: "thums-up", name: "Thums Up", short: "Thums Up", size: "750 ml", price: 40, stock: 18, emoji: "🥤", barcode: "8909000000013" },
  { id: "savlon", name: "Savlon Antiseptic Liquid", short: "Savlon Liquid", size: "100 ml", price: 38, stock: 6, emoji: "🧴", barcode: "8909000000014" },
  { id: "fevicol", name: "Fevicol MR Adhesive", short: "Fevicol MR", size: "100 g", price: 45, stock: 8, emoji: "🧴", barcode: "8909000000015" },
  { id: "led-bulb", name: "Wipro LED Bulb", short: "Wipro LED Bulb", size: "9 W", price: 85, stock: 14, emoji: "💡", barcode: "8909000000016" },
  { id: "batteries", name: "Eveready AA Batteries", short: "Eveready Batteries", size: "Pack of 2", price: 45, stock: 11, emoji: "🔋", barcode: "8909000000017" },
  { id: "pliers", name: "Taparia Combination Pliers", short: "Taparia Pliers", size: "6 inch", price: 180, stock: 6, emoji: "🛠️", barcode: "8909000000018" },
  { id: "notebook", name: "Classmate Notebook", short: "Classmate Notebook", size: "200 pages", price: 65, stock: 24, emoji: "📓", barcode: "8909000000019" },
  { id: "pencils", name: "Apsara Platinum Pencils", short: "Apsara Pencils", size: "Pack of 10", price: 45, stock: 18, emoji: "✏️", barcode: "8909000000020" },
  { id: "blue-pen", name: "Cello Blue Ball Pen", short: "Cello Blue Pen", size: "1 pen", price: 10, stock: 40, emoji: "🖊️", barcode: "8909000000021" },
  { id: "fevi-stick", name: "Fevi Stick", short: "Fevi Stick", size: "15 g", price: 30, stock: 13, emoji: "🖇️", barcode: "8909000000022" },
  { id: "colour-pencils", name: "Camlin Colour Pencils", short: "Camlin Colour Pencils", size: "Pack of 12", price: 75, stock: 10, emoji: "🖍️", barcode: "8909000000023" },
  { id: "scissors", name: "Maped Student Scissors", short: "Maped Scissors", size: "5 inch", price: 55, stock: 9, emoji: "✂️", barcode: "8909000000024" },
  { id: "a4-paper", name: "A4 Copier Paper", short: "A4 Copier Paper", size: "100 sheets", price: 95, stock: 17, emoji: "📄", barcode: "8909000000025" },
].map((item, index) => ({
  ...item,
  shopName: DEMO_SHOPS[index % DEMO_SHOPS.length],
}));
